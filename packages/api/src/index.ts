/**
 * Guardmail API server bootstrap.
 *
 * Composes auth + email + settings routes, applies middleware,
 * starts the email-processing worker, and exposes `/api/health`.
 */
import 'dotenv/config';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import type { ApiResponse } from '@guardmail/shared';
import { authRoutes } from './auth/routes';
import { emailRoutes } from './emails/routes';
import { settingsRoutes } from './settings/routes';
import { referralRoutes } from './referral/routes';
import { inboundRoutes } from './inbound/routes';
import { attachmentRoutes } from './attachments/routes';
import { resendWebhookRoutes } from './webhooks/resend';
import { stripeWebhookRoutes } from './webhooks/stripe';
import { adminRoutes } from './admin/routes';
import { requestLogger, corsMiddleware, errorHandler, rateLimitMiddleware } from './middleware/common';
import { requireAuthOrApiKey, requireAdmin } from './middleware/auth';
import type { AuthEnv } from './middleware/auth';
import { closeDb, ensureSchema } from './db';
import { startWorker } from './services/email-processor';
import { startScheduler } from './services/scheduler';
import { llmGuardClient } from './services/llm-guard';
import { clamavClient } from './services/clamav';

const app = new Hono();

// --- Global middleware -------------------------------------------------------
app.use('*', requestLogger);
app.use('*', corsMiddleware);
app.use('*', rateLimitMiddleware);
app.onError(errorHandler);

// --- Health check ------------------------------------------------------------
app.get('/api/health', async (c) => {
  const [llm, clam] = await Promise.all([
    llmGuardClient.isHealthy(),
    clamavClient.isHealthy(),
  ]);
  const body: ApiResponse<{
    status: string;
    llmGuard: boolean;
    clamav: boolean;
    time: string;
  }> = {
    success: true,
    data: {
      status: 'ok',
      llmGuard: llm,
      clamav: clam,
      time: new Date().toISOString(),
    },
  };
  return c.json(body);
});

// --- Routes ------------------------------------------------------------------
app.route('/api/auth', authRoutes);
app.route('/api/inbound', inboundRoutes);
// Attachment download: the GET download route is public (token-gated);
// the POST download-url route applies its own auth middleware internally.
app.route('/api/attachments', attachmentRoutes);
app.route('/api/webhooks/resend', resendWebhookRoutes);
app.route('/api/webhooks/stripe', stripeWebhookRoutes);

const protectedApi = new Hono<import('./middleware/auth').AuthEnv>();
protectedApi.use('*', requireAuthOrApiKey);
protectedApi.route('/emails', emailRoutes);
protectedApi.route('/settings', settingsRoutes);
protectedApi.route('/referral', referralRoutes);
app.route('/api', protectedApi);

// --- Admin-only routes -------------------------------------------------------
const adminApi = new Hono<AuthEnv>();
adminApi.use('*', requireAuthOrApiKey);
adminApi.use('*', requireAdmin);
adminApi.route('/', adminRoutes);
app.route('/api/admin', adminApi);

// --- Shutdown ----------------------------------------------------------------
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log('[api] Shutting down...');
  await closeDb();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

// --- Start -------------------------------------------------------------------
const PORT = Number(process.env.API_PORT ?? 3000);

if (require.main === module) {
  (async () => {
    try {
      await ensureSchema();
    } catch (e) {
      console.error('[api] Schema ensure failed (continuing):', e);
    }
    // Local inline mode also uses the durable worker so retries survive restarts.
    if ((process.env.EMAIL_WORKER_ENABLED ?? '1') === '1' || process.env.EMAIL_INLINE_PROCESS === '1') {
      startWorker({ shouldStop: () => stopping }).catch((e) => console.error('[api] Worker failed:', e));
    }
    // The monthly referral-reminder scheduler runs in the API process so
    // it doesn't need a separate worker. It's cheap (hourly Redis GET)
    // and idempotent via a Redis marker. Disable with REFERRAL_REMINDER_ENABLED=0.
    if (process.env.SCHEDULER_ENABLED !== '0') {
      startScheduler();
    }
    serve({ fetch: app.fetch, port: PORT, hostname: '0.0.0.0' }, (info) => {
      console.log(`[api] Guardmail API listening on http://localhost:${info.port}`);
    });
  })();
}

export { app };