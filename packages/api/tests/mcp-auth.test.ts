import { Hono } from 'hono';
import { requireAuth, signToken, type AuthEnv } from '../src/middleware/auth';
jest.mock('../src/db', () => ({
  userRepository: { findById: async () => ({ id: 'u', role: 'admin' }) },
}));

const app = new Hono<AuthEnv>();
app.use('*', requireAuth);
app.all('*', c => c.json({ agent: c.get('auth').isApiKey }));
function request(scope: 'mail.read' | 'mail', path: string, method = 'GET') {
  const token = signToken({ userId: 'u', mcpScope: scope });
  return app.request('/api/' + path, { method, headers: { authorization: 'Bearer ' + token } });
}

it('treats scoped JWTs as agents and denies unconsented requests even for admins', async () => {
  for (const scope of ['mail.read', 'mail'] as const) {
    expect(await (await request(scope, 'emails/inbox?limit=2')).json()).toEqual({ agent: true });
    for (const path of ['settings/api-key', 'admin/users', 'auth/account', 'emails/scanning']) {
      expect((await request(scope, path)).status).toBe(403);
    }
  }
  expect((await request('mail.read', 'emails/send', 'POST')).status).toBe(403);
  expect((await request('mail', 'emails/send', 'POST')).status).toBe(200);
});
