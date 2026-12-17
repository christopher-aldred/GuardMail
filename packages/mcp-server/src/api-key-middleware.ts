import type { RequestHandler } from 'express';

// Temporary migration path for private deployments only. Static keys are
// never accepted as OAuth bearer tokens or on the read-only public profile.
export function withLegacyApiKey(bearerAuth: RequestHandler, enabled: boolean): RequestHandler {
  return async (req, res, next) => {
    const key = req.get('x-api-key');
    if (!enabled || !key || req.get('authorization')) return bearerAuth(req, res, next);
    try {
      const origin = process.env.API_URL ?? 'http://localhost:3000';
      const response = await fetch(`${origin}/api/auth/verify-key`, {
        headers: { 'x-api-key': key }, redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        res.status(401).json({ error: 'Invalid API key' });
        return;
      }
      res.locals.apiKey = key;
    } catch {
      res.status(503).json({ error: 'Authentication unavailable' });
      return;
    }
    next();
  };
}
