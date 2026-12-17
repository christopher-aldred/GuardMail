// Run with DATABASE_URL pointing at a disposable migrated database and
// RUN_INGESTION_DB_TESTS=1. Do not run a worker against this database.
import { randomUUID } from 'node:crypto';
import { client, closeDb, emailRepository, ensureSchema, userRepository } from '../src/db';
import { inboundRoutes } from '../src/inbound/routes';

const integration = process.env.RUN_INGESTION_DB_TESTS === '1' && process.env.DATABASE_URL ? describe : describe.skip;
integration('PostgreSQL inbound delivery', () => {
  const key = randomUUID();
  const previousKey = process.env.INTERNAL_API_KEY;
  const users: { id: string; address: string }[] = [];

  beforeAll(async () => {
    await ensureSchema();
    process.env.INTERNAL_API_KEY = key;
    for (let n = 0; n < 2; n++) {
      const username = 'test' + randomUUID();
      const address = username + '@example.org';
      const user = await userRepository.create({
        username, customEmail: address, email: address, passwordHash: 'fixture', apiKey: randomUUID(),
      });
      users.push({ id: user.id, address });
    }
  });
  afterAll(async () => {
    if (previousKey === undefined) delete process.env.INTERNAL_API_KEY;
    else process.env.INTERNAL_API_KEY = previousKey;
    for (const user of users) await userRepository.delete(user.id);
    await closeDb();
  });

  it('resolves external IDs only inside the recipient mailbox and keeps blind copies private', async () => {
    const receive = async (to: string[], messageId?: string, inReplyTo?: string) => {
      const res = await inboundRoutes.request('/', {
        method: 'POST', headers: { 'x-internal-key': key },
        body: JSON.stringify({ from: 'sender@example.org', to, messageId, inReplyTo }),
      });
      expect(res.status).toBe(202);
      const json = await res.json() as { data: { created: { emailId: string }[] } };
      return Promise.all(json.data.created.map(row => emailRepository.findById(row.emailId)));
    };
    const [parent] = await receive([users[0].address], '<notice@example.org>');
    expect(parent).toMatchObject({ inReplyTo: null, externalMessageId: '<notice@example.org>' });
    const replies = await receive(users.map(u => u.address), undefined, '<notice@example.org>');
    expect(replies).toHaveLength(2);
    for (const [i, user] of users.entries()) {
      expect(replies.find(row => row?.userId === user.id)).toMatchObject({
        to: [user.address], externalMessageId: null, inReplyTo: i === 0 ? parent?.id : null,
      });
    }
  });

  it('commits one complete scanning job per recipient under concurrent retries', async () => {
    const providerId = 'resend:' + randomUUID();
    const message = {
      from: 'sender@example.org', subject: 'test', body: 'body', providerId,
      recipients: users.map(user => ({ userId: user.id, address: user.address })),
      attachments: [{ filename: 'file.txt', mimeType: 'text/plain', size: 1, content: 'YQ==' }],
    };
    const created = await Promise.all([emailRepository.receive(message), emailRepository.receive(message)]);
    expect(created.flat()).toHaveLength(2);
    const rows = await client`SELECT e.user_id, e.status, a.content, a.storage_path FROM emails e
      LEFT JOIN attachments a ON e.id = a.email_id WHERE e.provider_id = ${providerId}`;
    expect(rows).toHaveLength(2);
    for (const user of users) expect(rows).toContainEqual({
      user_id: user.id, status: 'scanning', content: 'YQ==', storage_path: '',
    });
  });
});
