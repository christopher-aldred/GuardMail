import { Readable } from 'node:stream';
import type { SMTPServerDataStream, SMTPServerSession } from 'smtp-server';
import { handleData } from '../src/index';

const originalFetch = global.fetch;
afterEach(() => { global.fetch = originalFetch; });

async function submit(header: string, data: unknown, status = 202) {
  const fetch = jest.fn().mockResolvedValue({ ok: status === 202, status, json: async () => ({ success: status === 202, data }) });
  global.fetch = fetch;
  const raw = ['From: sender@example.org', 'Message-ID: <abc@example.org>', 'In-Reply-To: <old@example.org>',
    ...(header ? [header] : []), '', 'Hello'].join('\r\n');
  const stream = Readable.from([Buffer.from(raw)]) as SMTPServerDataStream;
  const session = { envelope: { rcptTo: [{ address: 'Bcc@example.org' }, { address: 'bcc@example.org' }] } } as SMTPServerSession;
  const callback = jest.fn();
  await handleData(stream, session, callback);
  return { callback, payload: JSON.parse(fetch.mock.calls[0][1].body) };
}

it.each(['', 'To: other@example.org'])('uses only accepted envelope recipients with header "%s"', async header => {
  const { payload, callback } = await submit(header, { created: [{}], forwarded: [], rejected: [] });
  expect(payload.to).toEqual(['bcc@example.org']);
  expect(payload.messageId).toBe('<abc@example.org>');
  expect(payload.inReplyTo).toBe('<old@example.org>');
  expect(callback).toHaveBeenCalledWith();
});

it('accepts forwarding without mailbox delivery', async () => {
  const { callback } = await submit('', { created: [], forwarded: ['support@example.org'], rejected: [] });
  expect(callback).toHaveBeenCalledWith();
});

it('distinguishes unknown recipients from temporary forwarding failures', async () => {
  const unknown = await submit('', { created: [], forwarded: [], rejected: ['bcc@example.org'] });
  const retry = await submit('', {}, 503);
  expect(unknown.callback).toHaveBeenCalledWith(expect.objectContaining({ responseCode: 550 }));
  expect(retry.callback).toHaveBeenCalledWith(expect.objectContaining({ responseCode: 451 }));
});
