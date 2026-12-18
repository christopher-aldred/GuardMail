/** Hosted HTTP transport. Smithery stdio authentication is independent. */
import 'dotenv/config';
import express from 'express';
import {
  mcpAuthRouter,
} from '@modelcontextprotocol/sdk/server/auth/router.js';
import {
  requireBearerAuth,
} from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ApiClient } from './api-client';
import { buildMcpServer } from './server-factory';
import Redis from 'ioredis';
import { createOAuthProvider, backendSession } from './auth-provider';
import { redisStore, type OAuthStore } from './oauth-store';
import { withLegacyApiKey } from './api-key-middleware';

const PORT = Number(process.env.MCP_PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';

// The public base URL of this MCP server (used for OAuth metadata).
const PUBLIC_URL = process.env.MCP_PUBLIC_URL ?? `http://localhost:${PORT}`;
const BASE_URL = new URL(PUBLIC_URL);
const resource = new URL('/mcp', BASE_URL);

export function createHttpApp(store: OAuthStore) {
  const scope = process.env.MCP_READ_ONLY === 'true' ? 'mail.read' : 'mail';
  const oauthProvider = createOAuthProvider(store, resource, scope);

  const app = express();
  app.use(express.json());

  // OAuth metadata + authorization server endpoints (register, authorize, token, revoke)
  app.use(
    mcpAuthRouter({
      provider: oauthProvider,
      issuerUrl: BASE_URL,
      baseUrl: BASE_URL,
      serviceDocumentationUrl: new URL('https://aiguard.email/docs'),
      scopesSupported: [scope],
      resourceServerUrl: resource,
      resourceName: 'AI Guard Mail MCP',
    }),
  );

  const verificationToken = process.env.OPENAI_DOMAIN_VERIFICATION_TOKEN;
  app.get('/.well-known/openai-apps', (_req, res) => {
    if (!verificationToken) return res.sendStatus(404);
    return res.type('text/plain').send(verificationToken);
  });

  // Protected resource metadata (tells clients where the authorization server is)
  const resourceMetadataUrl = new URL('/.well-known/oauth-protected-resource/mcp', BASE_URL).href;

  const bearerAuth = requireBearerAuth({
    verifier: oauthProvider,
    requiredScopes: [scope],
    resourceMetadataUrl,
  });

  const authenticate = withLegacyApiKey(bearerAuth, scope === 'mail' && process.env.MCP_ALLOW_API_KEY === 'true');

  // MCP endpoint — Streamable HTTP transport (stateless mode)
  app.post('/mcp', authenticate, async (req, res) => {
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless
    });
    try {
      // Create a fresh server per request so the auth token is captured
      // in the closure and available to all tool/resource handlers.
      const client = res.locals.apiKey
        ? new ApiClient(res.locals.apiKey, true)
        : new ApiClient(backendSession(req.auth!));
      const mcpServer = buildMcpServer({ client });
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch {
      console.error('[mcp] Streamable HTTP request failed');
      if (!res.headersSent) {
        res.status(500).json({ error: 'MCP server error' });
      }
    }
    // Clean up the transport after each request (stateless)
    transport.close();
  });

  // Also handle GET for SSE streaming (optional, for clients that prefer SSE)
  app.get('/mcp', authenticate, async (_req, res) => {
    res.status(405).json({ error: 'GET not supported, use POST' });
  });

  // Delete for session cleanup
  app.delete('/mcp', authenticate, async (_req, res) => {
    res.status(204).end();
  });

  // Health check
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'guardmail-mcp' });
  });

  return app;
}

if (require.main === module) {
  const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
    maxRetriesPerRequest: 1,
    autoResendUnfulfilledCommands: false,
  });
  redis.on('error', () => console.error('[mcp] Redis unavailable'));
  createHttpApp(redisStore(redis)).listen(PORT, HOST, () => {
    console.log(`[mcp] Streamable HTTP server on http://${HOST}:${PORT}/mcp`);
    console.log(`[mcp] OAuth issuer: ${PUBLIC_URL}`);
  });
}
