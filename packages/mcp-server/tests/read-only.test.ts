import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildMcpServer } from '../src/server-factory';
import type { ApiClient } from '../src/api-client';

it('limits discovery, execution and returned fields on the directory endpoint', async () => {
  const previous = process.env.MCP_READ_ONLY;
  const api = {
    listInbox: jest.fn().mockResolvedValue([
      { status: 'inbox', subject: 'Report', createdAt: '2026-01-01T00:00:00Z', body: 'secret', attachments: [{ id: 'private', storagePath: 'secret' }],
        scanResults: [{ scanner: 'llm-guard', passed: true, state: 'clean' }, { scanner: 'clamav', attachmentId: 'private', passed: true, state: 'clean' }] },
      { status: 'scanning', subject: 'secret', scanResults: [] },
    ]),
    getSubscription: jest.fn().mockResolvedValue({
      tier: 'free', dailyLimit: 10, monthlyLimit: 100, sentToday: 2, sentThisMonth: 4,
      email: 'secret@example.org',
    }),
    sendEmail: jest.fn(),
  };
  process.env.MCP_READ_ONLY = 'true';
  const server = buildMcpServer({ client: api as unknown as ApiClient });
  if (previous === undefined) delete process.env.MCP_READ_ONLY;
  else process.env.MCP_READ_ONLY = previous;
  const client = new Client({ name: 'directory-test', version: '1' });
  const [a,b] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(a);
    await client.connect(b);
    const { tools } = await client.listTools();
    expect(tools.map(t => t.name).sort()).toEqual(['get_quota', 'list_inbox', 'list_quarantine', 'list_spam']);
    expect(client.getServerCapabilities()?.resources).toBeUndefined();
    await expect(client.readResource({ uri: 'guardmail://inbox' })).rejects.toThrow();
    const denied = await client.callTool({ name: 'send_email', arguments: {} });
    expect(denied.isError).toBe(true);
    expect(api.sendEmail).not.toHaveBeenCalled();
    const inbox = await client.callTool({ name: 'list_inbox', arguments: { limit: 1 } });
    expect(inbox.structuredContent).toEqual({ success: true, data: [{ subject: 'Report', createdAt: '2026-01-01T00:00:00Z', status: 'inbox' }] });
    const quota = await client.callTool({ name: 'get_quota' });
    expect(quota.isError).toBe(false);
    expect(JSON.stringify([inbox, quota])).not.toContain('secret');
    expect((await client.callTool({ name: 'list_inbox', arguments: { limit: 500 } })).isError).toBe(true);
    expect(api.listInbox).toHaveBeenCalledTimes(1);
  } finally {
    await client.close();
    await server.close();
  }
});
