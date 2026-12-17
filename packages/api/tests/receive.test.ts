import { createHmac } from 'node:crypto';
import { inboundRoutes } from '../src/inbound/routes';
import { resendWebhookRoutes } from '../src/webhooks/resend';
import { emailRepository, userRepository } from '../src/db';
import { llmGuardClient } from '../src/services/llm-guard';
import * as admin from '../src/services/admin-forward';

const originalFetch = global.fetch;
const originalEnv = process.env;
const testKey = 'fixture';
const secret = Buffer.from('secret').toString('base64');
const mail = { from: 'sender@example.org', to: ['demo@example.org'], subject: 'private subject' };
const support = 'help@aiguard.email';

function smtp(to: string[]) {
  return inboundRoutes.request('/', {
    method: 'POST', headers: { 'x-internal-key': testKey },
    body: JSON.stringify({ ...mail, to, messageId: '<mail@example.org>' }),
  });
}

function webhook(to = mail.to) {
  const body = JSON.stringify({ type: 'email.received', data: { ...mail, to, email_id: 'evt-1' } });
  const sig = createHmac('sha256', Buffer.from(secret, 'base64')).update('id.123.' + body).digest('base64');
  return resendWebhookRoutes.request('/', {
    method: 'POST', headers: { 'svix-id': 'id', 'svix-timestamp': '123', 'svix-signature': 'v1,' + sig }, body,
  });
}

beforeEach(() => {
  process.env = { ...originalEnv, INTERNAL_API_KEY: testKey, RESEND_API_KEY: testKey,
    ADMIN_FORWARD_EMAIL: 'admin@example.org', RESEND_WEBHOOK_SECRET: secret, EMAIL_DOMAIN: 'aiguard.email' };
  global.fetch = jest.fn().mockResolvedValue(Response.json({ text: '' }));
  jest.spyOn(userRepository, 'findByCustomEmail').mockResolvedValue({ id: 'user' } as never);
  jest.spyOn(emailRepository, 'receive').mockResolvedValue([{ recipient: mail.to[0], emailId: 'local' }]);
  jest.spyOn(llmGuardClient, 'scanEmail').mockResolvedValue({ passed: true } as never);
  jest.spyOn(admin, 'forwardToAdmin').mockResolvedValue({ forwarded: true });
});

afterEach(() => {
  jest.restoreAllMocks();
  process.env = originalEnv;
  global.fetch = originalFetch;
});

it.each([smtp, webhook])('reports forwarding and deduplicates mixed recipients on %p', async send => {
  const response = await send([support, ...mail.to, support.toUpperCase(), mail.to[0].toUpperCase()]);
  expect(response.status).toBe(202);
  expect(await response.json()).toMatchObject({ data: { forwarded: [support], created: [{ recipient: mail.to[0] }] } });
  expect(admin.forwardToAdmin).toHaveBeenCalledTimes(1);
  expect(emailRepository.receive).toHaveBeenCalledWith(expect.objectContaining({
    recipients: [{ userId: 'user', address: mail.to[0] }],
  }));
});

it.each([smtp, webhook])('does not commit local copies on temporary forwarding failure on %p', async send => {
  jest.mocked(admin.forwardToAdmin).mockResolvedValue({ forwarded: false });
  expect((await send([...mail.to, support])).status).toBe(503);
  expect(emailRepository.receive).not.toHaveBeenCalled();
});

it('keeps message IDs external and each delivery scoped to its own mailbox', async () => {
  await smtp(['demo@example.org']);
  expect(emailRepository.receive).toHaveBeenCalledWith(expect.objectContaining({ externalMessageId: '<mail@example.org>' }));
  expect(jest.mocked(emailRepository.receive).mock.calls[0][0]).not.toHaveProperty('inReplyTo');
});

it('retries retrieval instead of accepting an incomplete email, and allows a genuinely empty body', async () => {
  jest.mocked(fetch).mockResolvedValueOnce(new Response('', { status: 503 }));
  expect((await webhook()).status).toBe(503);
  expect(emailRepository.receive).not.toHaveBeenCalled();
  expect((await webhook()).status).toBe(202);
  expect(emailRepository.receive).toHaveBeenCalledWith(expect.objectContaining({ providerId: 'resend:evt-1', body: '' }));
});

it('never persists or logs signed links, addresses or subjects on failure or success', async () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  const url = 'https://example.org/file?token=private';
  const file = { id: 'att', filename: 'file.txt' };
  for (const success of [false, true]) {
    jest.mocked(fetch).mockResolvedValueOnce(Response.json({ text: 'mail', attachments: [file] }))
      .mockResolvedValueOnce(Response.json({ data: [{ ...file, download_url: url }] }));
    if (success) jest.mocked(fetch).mockResolvedValueOnce(new Response('bytes'));
    else jest.mocked(fetch).mockRejectedValueOnce(new Error(url));
    expect((await webhook()).status).toBe(success ? 202 : 503);
  }
  expect(emailRepository.receive).toHaveBeenCalledTimes(1);
  const saved = jest.mocked(emailRepository.receive).mock.calls[0][0];
  expect(saved.attachments?.[0].content).toBe(Buffer.from('bytes').toString('base64'));
  expect(JSON.stringify(saved)).not.toContain(url);
  expect(JSON.stringify([log.mock.calls, warn.mock.calls])).not.toMatch(/@example|private subject|token=private/);
});

it('holds reserved-address forwarding during scanner outages and rejects blocked messages', async () => {
  jest.mocked(llmGuardClient.scanEmail)
    .mockResolvedValueOnce({ pending: true, passed: false } as never)
    .mockResolvedValueOnce({ passed: false } as never);
  expect((await smtp([support])).status).toBe(503);
  const blocked = await webhook([support]);
  expect(await blocked.json()).toMatchObject({ data: { forwarded: [], rejected: [support] } });
  expect(admin.forwardToAdmin).not.toHaveBeenCalled();
});
