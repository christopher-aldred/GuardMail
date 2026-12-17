import { Hono } from 'hono';
import { attachmentRoutes } from '../src/attachments/routes';
import { emailRoutes } from '../src/emails/routes';
import { requireAuthOrApiKey, type AuthEnv } from '../src/middleware/auth';
import { attachmentRepository, emailRepository, scanResultRepository, userRepository } from '../src/db';

jest.mock('../src/db', () => ({
  userRepository: { findByApiKey: jest.fn() },
  emailRepository: { findById: jest.fn(), updateStatus: jest.fn() },
  attachmentRepository: { findById: jest.fn(), listMetadata: jest.fn() },
  scanResultRepository: { listByEmail: jest.fn() },
}));

const app = new Hono<AuthEnv>();
app.use('/api/emails/*', requireAuthOrApiKey);
app.route('/api/emails', emailRoutes);
app.route('/api/attachments', attachmentRoutes);
const headers = { 'x-api-key': 'fixture' };
const email = { id: 'mail', userId: 'owner', status: 'inbox', subject: 'private', body: 'secret' };
const metadata = { id: 'file', emailId: 'mail', filename: 'fixture.txt', size: 1, mimeType: 'text/plain' };
const attachment = { ...metadata, storagePath: 'https://example.org/private-token', content: 'YQ==' };
const llm = { scanner: 'llm-guard', passed: true, state: 'clean' };
const clam = { scanner: 'clamav', passed: true, state: 'clean', attachmentId: 'file' };
const mint = () => app.request('/api/attachments/file/download-url', { method: 'POST', headers });

describe('attachment access', () => {
  beforeEach(() => {
    (userRepository.findByApiKey as jest.Mock).mockResolvedValue({ id: 'owner' });
    (emailRepository.findById as jest.Mock).mockResolvedValue(email);
    (emailRepository.updateStatus as jest.Mock).mockResolvedValue(email);
    (attachmentRepository.findById as jest.Mock).mockResolvedValue(attachment);
    (attachmentRepository.listMetadata as jest.Mock).mockResolvedValue([metadata]);
    (scanResultRepository.listByEmail as jest.Mock).mockResolvedValue([llm, clam]);
  });

  it('returns only public metadata and rechecks scan state on redemption', async () => {
    const detail = await app.request('/api/emails/mail', { headers });
    const body = await detail.json() as { data: { attachments: unknown[] } };
    expect(body.data.attachments).toEqual([metadata]);
    const grant = await mint();
    const { data } = await grant.json() as { data: { url: string } };
    const url = new URL(data.url);
    const path = url.pathname + url.search;
    expect(await (await app.request(path)).text()).toBe('a');
    (emailRepository.findById as jest.Mock).mockResolvedValue({ ...email, status: 'quarantine' });
    expect((await app.request(path)).status).toBe(403);
    expect((await mint()).status).toBe(403);
  });

  it('does not issue a URL for missing, pending, mismatched or failed evidence', async () => {
    for (const scans of [
      [], [llm], [llm, { ...clam, attachmentId: 'different' }],
      [llm, { ...clam, passed: false, state: 'pending' }],
      [llm, { ...clam, passed: false, state: 'failed' }],
    ]) {
      (scanResultRepository.listByEmail as jest.Mock).mockResolvedValue(scans);
      expect((await mint()).status).toBe(403);
    }
  });

  it('suppresses attachment metadata and message content after manual release', async () => {
    (scanResultRepository.listByEmail as jest.Mock).mockResolvedValue([llm, { ...clam, passed: false, state: 'failed' }]);
    (emailRepository.findById as jest.Mock).mockResolvedValueOnce({ ...email, status: 'quarantine' });
    const move = await app.request('/api/emails/mail/move-to-inbox', { method: 'POST', headers });
    expect(await move.json()).toEqual({ success: true, data: { id: 'mail', status: 'inbox' } });
    const detail = await app.request('/api/emails/mail', { headers });
    const json = await detail.text();
    expect(json).not.toMatch(/private-token|fixture.txt|secret/);
    expect(JSON.parse(json).data.attachments).toEqual([]);
    expect((await mint()).status).toBe(403);
  });

  it('never redirects to provider storage and refuses foreign ownership', async () => {
    (attachmentRepository.findById as jest.Mock).mockResolvedValueOnce({ ...attachment, content: null });
    expect((await mint()).status).toBe(404);
    (emailRepository.findById as jest.Mock).mockResolvedValueOnce({ ...email, userId: 'other' });
    expect((await mint()).status).toBe(404);
  });
});
