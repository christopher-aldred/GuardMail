import { createHash, randomBytes } from 'node:crypto';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createHttpApp } from '../src/http-server';
import Redis from 'ioredis';
import { redisStore, type OAuthStore } from '../src/oauth-store';

const records = new Map<string, string>();
// Opt in with a disposable Redis database to exercise the deployed Lua CAS.
const redis = process.env.MCP_TEST_REDIS_URL ? new Redis(process.env.MCP_TEST_REDIS_URL, {
  maxRetriesPerRequest: 1,
  keyPrefix: 'test:' + randomBytes(12).toString('hex') + ':',
}) : undefined;
const store: OAuthStore = redis ? redisStore(redis) : {
  async get(k) { return records.get(k) ?? null; },
  async put(k, v) { records.set(k, v); },
  async replace(k, prev, next) {
    if (records.get(k) !== prev) return false;
    if (next) records.set(k, next);
    else records.delete(k);
    return true;
  },
};
const request = global.fetch;
const origin = process.env.MCP_PUBLIC_URL ?? `http://localhost:${process.env.MCP_PORT ?? 3001}`;
const resource = new URL('/mcp', origin).href;
const redirect_uri = 'https://client.example/callback';
const verifier = randomBytes(32).toString('base64url');
const challenge = createHash('sha256').update(verifier).digest('base64url');
const session = 'header.' + Buffer.from(JSON.stringify({
  exp: Math.floor(Date.now() / 1000) + 86400, mcpScope: 'mail.read',
})).toString('base64url') + '.signature';

let server: Server;
let url: string;
const priorMode = process.env.MCP_READ_ONLY;
const priorLegacy = process.env.MCP_ALLOW_API_KEY;
function start() {
  server = createHttpApp(store).listen(0);
  url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
}

beforeAll(() => {
  process.env.MCP_READ_ONLY = 'true';
  process.env.MCP_ALLOW_API_KEY = 'true';
  start();
  jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
    if (String(input).includes('/api/emails/inbox?')) {
      expect(init?.headers).toMatchObject({ authorization: 'Bearer ' + session });
      return Response.json({ success: true, data: [] });
    }
    expect(String(input)).toMatch(/\/api\/auth\/login$/);
    expect(init?.headers).toMatchObject({ 'x-guardmail-mcp-scope': 'mail.read' });
    return Response.json({ data: { token: session } });
  });
});
afterEach(() => { if (jest.isMockFunction(Date.now)) Date.now.mockRestore(); });
afterAll(() => {
  jest.restoreAllMocks();
  server.close();
  redis?.disconnect();
  if (priorMode === undefined) delete process.env.MCP_READ_ONLY;
  else process.env.MCP_READ_ONLY = priorMode;
  if (priorLegacy === undefined) delete process.env.MCP_ALLOW_API_KEY;
  else process.env.MCP_ALLOW_API_KEY = priorLegacy;
});

function form(path: string, fields: Record<string, string>) {
  return request(url + path, {
    method: 'POST', body: new URLSearchParams(fields), headers: { origin }, redirect: 'manual',
  });
}
async function register() {
  const r = await request(url + '/register', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: '<Client>', redirect_uris: [redirect_uri], token_endpoint_auth_method: 'none' }),
  });
  expect(r.status).toBe(201);
  return (await r.json()).client_id as string;
}
function fields(client_id: string) {
  return { client_id, redirect_uri, resource, response_type: 'code', code_challenge: challenge,
    code_challenge_method: 'S256', scope: 'mail.read', state: 'request-state' };
}
async function authorize(client_id: string) {
  const r = await form('/authorize', { ...fields(client_id), username: 'demo', password: 'demo-password' });
  expect(r.status).toBe(303);
  const location = new URL(r.headers.get('location')!);
  expect(location.searchParams.get('state')).toBe('request-state');
  return { client_id, code: location.searchParams.get('code')!, code_verifier: verifier,
    grant_type: 'authorization_code', redirect_uri, resource };
}
function access(token: string) {
  return request(url + '/mcp', { method: 'DELETE', headers: { authorization: 'Bearer ' + token } });
}

it('requires browser consent, escapes client names and rejects static credentials in read-only mode', async () => {
  const client = await register();
  const page = await request(url + '/authorize?' + new URLSearchParams({ ...fields(client), api_key: 'ignored' }));
  expect(await page.text()).toContain('&lt;Client&gt;');
  expect((await access('old-api-key')).status).toBe(401);
  expect((await request(url + '/mcp', { method: 'DELETE', headers: { 'x-api-key': 'old-key' } })).status).toBe(401);
  expect((await (await request(url + '/.well-known/oauth-protected-resource/mcp')).json()).resource).toBe(resource);
});

it('binds a single-use code to S256, client, redirect URI, resource and scope', async () => {
  const client = await register();
  const grant = await authorize(client);
  for (const patch of [{ client_id: await register() }, { redirect_uri: redirect_uri + '/elsewhere' },
    { resource: 'https://other.example/mcp' }, { code_verifier: 'incorrect' }]) {
    expect((await form('/token', { ...grant, ...patch })).status).toBe(400);
  }
  const exchanges = await Promise.all([form('/token', grant), form('/token', grant)]);
  expect(exchanges.map(r => r.status).sort()).toEqual([200, 400]);
  const tokens = await exchanges.find(r => r.ok)!.json();
  expect(tokens).toMatchObject({ expires_in: 900, scope: 'mail.read' });
  expect(JSON.stringify(tokens)).not.toContain(session);
  expect((await access(tokens.access_token)).status).toBe(204);
});

it('uses the delegated JWT only on the backend leg of a tool call', async () => {
  const tokens = await (await form('/token', await authorize(await register()))).json();
  const response = await request(url + '/mcp', {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + tokens.access_token,
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_inbox', arguments: {} },
    }),
  });
  const body = await response.text();
  expect(response.status).toBe(200);
  expect(body).toContain('"isError":false');
  expect(body).not.toContain(session);
});

it('persists across app restarts and isolates rotation, revocation and reconnect by client', async () => {
  const a = await register();
  const b = await register();
  const first = await (await form('/token', await authorize(a))).json();
  const second = await (await form('/token', await authorize(b))).json();
  server.close();
  start();
  const refresh = { client_id: a, grant_type: 'refresh_token', refresh_token: first.refresh_token };
  expect((await form('/token', { ...refresh, scope: 'mail' })).status).toBe(400);
  expect((await form('/token', { ...refresh, client_id: b })).status).toBe(400);
  const rotated = await (await form('/token', refresh)).json();
  expect((await form('/token', refresh)).status).toBe(400);
  expect((await access(first.access_token)).status).toBe(401);
  await form('/revoke', { client_id: b, token: rotated.access_token });
  expect((await access(rotated.access_token)).status).toBe(204);
  expect((await form('/revoke', { client_id: a, token: rotated.refresh_token })).status).toBe(200);
  expect((await access(rotated.access_token)).status).toBe(401);
  expect((await access(second.access_token)).status).toBe(204);
  expect((await form('/token', await authorize(a))).status).toBe(200);
});

it('expires codes and access tokens even when Redis has not evicted the record yet', async () => {
  const client = await register();
  const tokens = await (await form('/token', await authorize(client))).json();
  const pending = await authorize(client);
  const time = Date.now();
  jest.spyOn(Date, 'now').mockReturnValue(time + 901000);
  expect((await form('/token', pending)).status).toBe(400);
  expect((await access(tokens.access_token)).status).toBe(401);
});
