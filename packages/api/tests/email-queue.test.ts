// Point GUARDMAIL_TEST_DATABASE_URL at a disposable, migrated GuardMail database.
// The tests only claim their own messages. All scanners and Resend are mocked.
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';

const url = process.env.GUARDMAIL_TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;
const integration = url ? describe : describe.skip;

integration('Postgres email queue', () => {
  const { db, users, emails, emailRepository, scanResultRepository, ensureSchema, closeDb } =
    require('../src/db') as typeof import('../src/db');
  const { emailQueue, MAX_ATTEMPTS } =
    require('../src/services/email-queue') as typeof import('../src/services/email-queue');
  const { processEmail } =
    require('../src/services/email-processor') as typeof import('../src/services/email-processor');
  const { clamavClient } =
    require('../src/services/clamav') as typeof import('../src/services/clamav');
  const { llmGuardClient } =
    require('../src/services/llm-guard') as typeof import('../src/services/llm-guard');

  const userId = randomUUID();
  const from = `${userId}@example.org`;
  const originalPass = process.env.SMTP_PASS;
  const create = (status: 'pending' | 'scanning' = 'pending') => emailRepository.create({
    userId, from, to: ['fixture@example.org'], subject: 'fixture', body: 'text', status,
    attachments: [{ filename: 'test.txt', size: 1, mimeType: 'text/plain', content: 'YQ==' }],
  });
  const expire = (id: string) => db.update(emails)
    .set({ processAfter: sql`now() - interval '1 second'` }).where(eq(emails.id, id));

  beforeAll(async () => {
    await ensureSchema();
    await db.insert(users).values({
      id: userId, username: userId, email: from, customEmail: from, passwordHash: 'fixture',
    });
    process.env.SMTP_PASS = 'fixture';
  });
  beforeEach(() => {
    jest.spyOn(llmGuardClient, 'scanEmail').mockResolvedValue({
      passed: true, riskScore: 0, details: 'clean', sanitizedText: '', results: {}, riskScores: {}, scannersUsed: [],
    });
    jest.spyOn(clamavClient, 'scanBuffer').mockResolvedValue({ passed: true, riskScore: 0, details: 'clean' });
    jest.spyOn(global, 'fetch').mockImplementation(async () => Response.json({ id: 'delivery' }));
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    if (originalPass === undefined) delete process.env.SMTP_PASS;
    else process.env.SMTP_PASS = originalPass;
    await db.delete(users).where(eq(users.id, userId));
    await closeDb();
  });

  it('reclaims a crashed worker, replaces partial results and fences stale completion', async () => {
    const { id } = await create('scanning');
    const claims = await Promise.all([emailQueue.claim(id), emailQueue.claim(id)]);
    const held = claims.filter(Boolean);
    expect(held).toHaveLength(1);
    await scanResultRepository.create({ emailId: id, scanner: 'llm-guard', passed: false, riskScore: 0, details: 'partial' });
    await expire(id);
    expect(await processEmail(id)).toBe('clean');
    expect(await emailQueue.finish(held[0]!, 'quarantine')).toBe(false);
    expect((await emailRepository.findById(id))?.status).toBe('inbox');
    const scans = await scanResultRepository.listByEmail(id);
    expect(scans).toHaveLength(2);
    expect(scans.every(scan => scan.passed)).toBe(true);
    expect(await processEmail(id)).toBeNull();
  });

  it('rolls back the status change if a scan row cannot be persisted', async () => {
    const { id } = await create('scanning');
    const claim = await emailQueue.claim(id);
    await expect(emailQueue.finish(claim!, 'inbox', [{
      emailId: id, attachmentId: randomUUID(), scanner: 'clamav', passed: true,
      riskScore: 0, details: 'invalid attachment reference', scannedAt: new Date(),
    }])).rejects.toThrow();
    expect((await emailRepository.findById(id))?.status).toBe('scanning');
    expect(await scanResultRepository.listByEmail(id)).toHaveLength(0);
    await expire(id);
    await processEmail(id);
    expect((await emailRepository.findById(id))?.status).toBe('inbox');
  });

  it('reports an unsuccessful admin copy without retrying local delivery', async () => {
    const admin = require('../src/services/admin-forward') as typeof import('../src/services/admin-forward');
    jest.spyOn(admin, 'shouldForwardToAdmin').mockReturnValue(true);
    jest.spyOn(admin, 'forwardToAdmin').mockResolvedValue({ forwarded: false });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { id } = await create('scanning');
    await processEmail(id);
    expect(warn).toHaveBeenCalledWith(`[processor] Admin forward failed for ${id}`);
    expect((await emailRepository.findById(id))?.status).toBe('inbox');
    expect(await processEmail(id)).toBeNull();
  });

  it('retries an unavailable attachment scanner before delivering', async () => {
    const { id } = await create();
    jest.mocked(clamavClient.scanBuffer).mockResolvedValueOnce({
      passed: false, pending: true, riskScore: 0, details: 'pending',
    });
    expect(await processEmail(id)).toBe('scan-pending');
    expect(await processEmail(id)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    await expire(id);
    expect(await processEmail(id)).toBe('clean');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((await emailRepository.findById(id))?.status).toBe('sent');
    expect(await scanResultRepository.listByEmail(id)).toHaveLength(2);
  });

  it('reuses the same provider key and request after acceptance but before acknowledgement', async () => {
    const { id } = await create();
    jest.spyOn(emailQueue, 'finish').mockRejectedValueOnce(new Error('lost connection'));
    await processEmail(id);
    await expire(id);
    expect(await processEmail(id)).toBe('clean');
    const sends = jest.mocked(fetch).mock.calls.map(([, request]) => ({
      key: new Headers(request?.headers).get('Idempotency-Key'), body: request?.body,
    }));
    expect(sends).toHaveLength(2);
    expect(sends[0].key).toBe(`outbound/${id}`);
    expect(sends[1]).toEqual(sends[0]);
    expect((await emailRepository.findById(id))?.status).toBe('sent');
    expect(await processEmail(id)).toBeNull();
  });

  it('quarantines persistent provider failures after bounded retries', async () => {
    const { id } = await create();
    jest.mocked(fetch).mockImplementation(async () => new Response(null, { status: 503 }));
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      await expire(id);
      await processEmail(id);
    }
    expect(fetch).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect((await emailRepository.findById(id))?.status).toBe('quarantine');
    expect(await processEmail(id)).toBeNull();
  });

  it('holds ambiguous pre-upgrade and stale sends for manual review', async () => {
    const legacy = await create();
    await scanResultRepository.create({ emailId: legacy.id, scanner: 'llm-guard', passed: true, riskScore: 0, details: 'legacy' });
    const stale = await create();
    await db.update(emails).set({ createdAt: sql`now() - interval '24 hours'` }).where(eq(emails.id, stale.id));
    for (const { id } of [legacy, stale]) {
      await processEmail(id);
      expect((await emailRepository.findById(id))?.status).toBe('quarantine');
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
