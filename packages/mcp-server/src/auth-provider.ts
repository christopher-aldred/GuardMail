import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { AuthorizationParams, OAuthServerProvider } from '@modelcontextprotocol/sdk/server/auth/provider.js';
import type { OAuthClientInformationFull, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import {
  InvalidGrantError, InvalidScopeError, InvalidTargetError, InvalidTokenError, InvalidClientMetadataError,
} from '@modelcontextprotocol/sdk/server/auth/errors.js';
import type { OAuthStore } from './oauth-store';

const now = () => Math.floor(Date.now() / 1000);
const random = () => randomBytes(32).toString('base64url');
const digest = (input: string) => createHash('sha256').update(input).digest('base64url');
const CODE_TTL = 300;
const ACCESS_TTL = 900;

interface Grant {
  clientId: string;
  scope: string;
  resource: string;
  // A restricted backend session. Never return this value over OAuth or
  // attach it to AuthInfo, which is passed to MCP request handlers.
  session: string;
  expires: number;
  code?: { hash: string; challenge: string; redirectUri: string; expires: number };
  tokens?: { accessHash: string; refreshHash: string; accessExpires: number };
}

async function login(username: string, password: string, scope: string) {
  const origin = process.env.API_URL ?? 'http://localhost:3000';
  const response = await fetch(`${origin}/api/auth/login`, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    headers: { 'content-type': 'application/json', 'x-guardmail-mcp-scope': scope },
    body: JSON.stringify({ username, password }),
  });
  if (!response.ok) return;
  const data = await response.json() as { data?: { token?: string } };
  const session = data.data?.token;
  if (!session) return;
  // The API verifies the signature on every request. Refuse an old API
  // deployment that ignored the scope header and issued a web session.
  const claims = JSON.parse(Buffer.from(session.split('.')[1], 'base64url').toString());
  if (claims.mcpScope !== scope || !Number.isSafeInteger(claims.exp) || claims.exp <= now()) return;
  return { session, expires: claims.exp as number };
}

const sessions = new WeakMap<AuthInfo, string>();
export function backendSession(auth: AuthInfo) {
  const session = sessions.get(auth);
  if (!session) throw new InvalidTokenError('Missing delegated session');
  return session;
}

export function createOAuthProvider(store: OAuthStore, resource: URL, scope: 'mail' | 'mail.read'): OAuthServerProvider {
  const prefix = `guardmail:oauth:${digest(resource.href)}:`;
  const clientKey = (id: string) => prefix + 'client:' + digest(id);
  const grantKey = (id: string) => prefix + 'grant:' + id;

  function checkTarget(target?: URL, scopes?: string[]) {
    if (target && target.href !== resource.href) throw new InvalidTargetError('Unexpected MCP resource');
    if (scopes?.length && (scopes.length !== 1 || scopes[0] !== scope)) {
      throw new InvalidScopeError('Unsupported mail permissions');
    }
  }

  async function lookup(token: string) {
    if (!/^[\w-]{43}\.[\w-]{43}$/.test(token)) return;
    const id = token.split('.')[0];
    const raw = await store.get(grantKey(id));
    if (!raw) return;
    const grant: Grant = JSON.parse(raw);
    if (grant.resource !== resource.href || grant.scope !== scope || grant.expires <= now()) return;
    return { id, raw, grant };
  }

  async function codeFor(client: OAuthClientInformationFull, code: string) {
    const record = await lookup(code);
    const pending = record?.grant.code;
    if (!record || !pending || pending.expires <= now() || pending.hash !== digest(code)
      || record.grant.clientId !== client.client_id) throw new InvalidGrantError('Invalid or expired code');
    return { record, pending };
  }

  async function issue(record: { id: string; raw: string; grant: Grant }): Promise<OAuthTokens> {
    const { id, raw, grant } = record;
    const access = id + '.' + random();
    const refresh = id + '.' + random();
    const remaining = grant.expires - now();
    if (remaining <= 0) throw new InvalidGrantError('Session expired');
    const lifetime = Math.min(ACCESS_TTL, remaining);
    delete grant.code;
    grant.tokens = { accessHash: digest(access), refreshHash: digest(refresh), accessExpires: now() + lifetime };
    if (!await store.replace(grantKey(id), raw, JSON.stringify(grant), remaining)) {
      throw new InvalidGrantError('Grant was revoked or already used');
    }
    return { access_token: access, refresh_token: refresh, expires_in: lifetime, token_type: 'Bearer', scope };
  }

  return {
    clientsStore: {
      async getClient(id) {
        const raw = await store.get(clientKey(id));
        return raw ? JSON.parse(raw) : undefined;
      },
      async registerClient(client) {
        for (const uri of client.redirect_uris) {
          const url = new URL(uri);
          const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
          if (url.hash || url.username || url.password ||
              !(url.protocol === 'https:' || (loopback && url.protocol === 'http:'))) {
            throw new InvalidClientMetadataError('Use HTTPS or a loopback redirect URI');
          }
        }
        const full = { ...client, client_id: randomUUID(), client_id_issued_at: now() };
        await store.put(clientKey(full.client_id), JSON.stringify(full));
        return full;
      },
    },

    async authorize(client, params, res) {
      checkTarget(params.resource, params.scopes);
      res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
      res.set('Referrer-Policy', 'no-referrer');
      if (!/^[\w-]{43}$/.test(params.codeChallenge)) {
        res.status(400).send('A valid S256 challenge is required.');
        return;
      }
      const { username, password } = res.req.body ?? {};
      if (res.req.method !== 'POST' || typeof username !== 'string' || typeof password !== 'string') {
        res.send(renderForm(params, client, scope));
        return;
      }
      if (res.req.get('origin') !== resource.origin) {
        res.status(403).send('Open the authorization page and try again.');
        return;
      }
      const session = await login(username, password, scope);
      if (!session) {
        res.status(401).send(renderForm(params, client, scope, true));
        return;
      }
      const id = random();
      const code = id + '.' + random();
      const grant: Grant = {
        ...session, clientId: client.client_id, scope, resource: resource.href,
        code: { hash: digest(code), challenge: params.codeChallenge, redirectUri: params.redirectUri, expires: now() + CODE_TTL },
      };
      await store.put(grantKey(id), JSON.stringify(grant), CODE_TTL);
      const redirect = new URL(params.redirectUri);
      redirect.searchParams.set('code', code);
      if (params.state !== undefined) redirect.searchParams.set('state', params.state);
      res.redirect(303, redirect.href);
    },

    // The SDK checks S256 before calling exchangeAuthorizationCode.
    skipLocalPkceValidation: false,
    async challengeForAuthorizationCode(client, code) {
      return (await codeFor(client, code)).pending.challenge;
    },
    async exchangeAuthorizationCode(client, code, _verifier, redirectUri, target) {
      checkTarget(target);
      const { record, pending } = await codeFor(client, code);
      if (pending.redirectUri !== redirectUri) throw new InvalidGrantError('Redirect URI mismatch');
      return issue(record);
    },
    async exchangeRefreshToken(client, refresh, scopes, target) {
      checkTarget(target, scopes);
      const record = await lookup(refresh);
      if (!record || record.grant.clientId !== client.client_id || record.grant.tokens?.refreshHash !== digest(refresh)) {
        throw new InvalidGrantError('Invalid refresh token');
      }
      return issue(record);
    },
    async verifyAccessToken(token) {
      const grant = (await lookup(token))?.grant;
      if (!grant?.tokens || grant.tokens.accessHash !== digest(token) || grant.tokens.accessExpires <= now()) {
        throw new InvalidTokenError('Invalid or expired access token');
      }
      const auth = { token, clientId: grant.clientId, resource, scopes: [scope], expiresAt: grant.tokens.accessExpires };
      sessions.set(auth, grant.session);
      return auth;
    },
    async revokeToken(client, { token }) {
      const record = await lookup(token);
      if (!record || record.grant.clientId !== client.client_id) return;
      const pair = record.grant.tokens;
      if (pair && [pair.accessHash, pair.refreshHash].includes(digest(token))) {
        await store.replace(grantKey(record.id), record.raw, null, 0);
      }
    },
  };
}

function escapeHtml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderForm(params: AuthorizationParams, client: OAuthClientInformationFull, scope: string, error = false) {
  const fields = {
    response_type: 'code', client_id: client.client_id, redirect_uri: params.redirectUri,
    code_challenge: params.codeChallenge, code_challenge_method: 'S256', state: params.state ?? '',
    scope, ...(params.resource && { resource: params.resource.href }),
  };
  return `<!doctype html><html lang="en"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Connect AI Guard Mail</title>
  <style>
    body { margin: 0; background: #070e1d; color: #e2e8f0; font: 16px/1.5 system-ui; }
    main { max-width: 28rem; margin: 5vh auto; padding: 2rem; overflow-wrap: anywhere; }
    input, button { width: 100%; padding: .8rem; margin: .3rem 0 1rem; box-sizing: border-box; border: 0; border-radius: .5rem; font: inherit; }
    button { background: #2563eb; color: white; cursor: pointer; }
  </style></head><body><main>
  <h1>Connect AI Guard Mail</h1>
  <p><strong>${escapeHtml(client.client_name ?? 'An application')}</strong> at
    <strong>${escapeHtml(new URL(params.redirectUri).origin)}</strong> requests permission to
    ${scope === 'mail.read' ? 'read mailbox summaries and quota only' :
      'read, send, move and delete mail, download attachments, view quota and change filtering and security settings'}.</p>
  <p>Only approve an application you trust. Close this page to cancel.</p>
  ${error ? '<p role="alert">Sign-in failed. Check your credentials and try again.</p>' : ''}
  <form method="post" action="/authorize">
    ${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${escapeHtml(v)}">`).join('')}
    <label>Username or email<input name="username" autocomplete="username" required></label>
    <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
    <button type="submit">Sign in and allow access</button>
  </form></main></body></html>`;
}
