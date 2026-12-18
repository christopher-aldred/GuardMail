/**
 * Email routes: inbox/spam/quarantine listing, send, get, delete.
 *
 * Security invariant: when the caller authenticated via an API key
 * (`auth.isApiKey`, i.e. an MCP consumer), unscanned email content is
 * NEVER exposed. See `isEmailScanned` / `redactEmailBody` in the
 * shared security module.
 */
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { v4 as uuid } from 'uuid';
import type { ApiResponse, EmailStatus, Tier } from '@guardmail/shared';
import { TIERS, isEmailScanned, isEmailStatus, shouldRedactForMcp, redactQuarantinedForMcp } from '@guardmail/shared';
import type { AuthEnv } from '../middleware/auth';
import {
  emailRepository,
  scanResultRepository,
  attachmentRepository,
} from '../db';
import { sendEmailSchema } from '../auth/schemas';
import { isSmtpConfigured } from '../services/smtp-relay';

export const emailRoutes = new Hono<AuthEnv>();

// Keep internal provider identifiers, headers and processing data private.
function publicEmail(row: NonNullable<Awaited<ReturnType<typeof emailRepository.findById>>>) {
  const { id, userId, from, to, subject, body, bodyHtml, status, threadId, inReplyTo, createdAt, readAt } = row;
  return { id, userId, from, to, subject, body, bodyHtml, status, threadId, inReplyTo, createdAt, readAt };
}

// ---------------------------------------------------------------------------
// Send limits — driven by the user's subscription tier (see shared TIERS).
// ---------------------------------------------------------------------------

/**
 * Unverified Free accounts have a lifetime cap on sent emails so they
 * cannot abuse the mailbox before proving they control their address.
 */
const UNVERIFIED_LIFETIME_LIMIT = Number(process.env.UNVERIFIED_SEND_LIMIT ?? 100);

/** Returns the UTC midnight that begins the current day. */
function startOfTodayUtc(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Returns the UTC midnight that begins the current calendar month. */
function startOfMonthUtc(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
}

/** Resolve the tier config for a user, falling back to Free. */
function tierOf(user: { tier?: Tier | null }) {
  return TIERS[(user.tier ?? 'free') as Tier] ?? TIERS.free;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Parse an optional ISO 8601 date query parameter. Returns `undefined`
 * when absent (so callers can omit it). Throws 400 when the value is
 * present but not a parseable date — surfaces a clear error to the API
 * / MCP consumer rather than silently treating it as "no filter".
 */
function parseDateQuery(value: string | undefined, field: string): Date | undefined {
  if (value === undefined || value === '') return undefined;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    throw new HTTPException(400, {
      message: `Invalid date for \`${field}\` (expected ISO 8601): ${value}`,
    });
  }
  return d;
}

/**
 * Enrich raw email rows with their persisted scan results and, for MCP
 * (API-key) callers, enforce the "never expose unscanned content"
 * invariant:
 *   - drop emails whose status is a holding/pending status, or that
 *     have no persisted scan results, and
 *   - redact the subject/body of quarantined (or scanner-failed) mail
 *     so prompt-injection payloads cannot reach an agent's context.
 *
 * Shared by every list endpoint and the search endpoint so the safety
 * rules apply identically whether the rows came from a status-bucket
 * listing or a subject/body/date search.
 */
async function finalizeList(
  auth: AuthEnv['Variables']['auth'],
  rows: Awaited<ReturnType<typeof emailRepository.listByUserStatus>>,
) {
  const scans = await scanResultRepository.listByEmails(rows.map((r) => r.id));
  const scansByEmail = new Map<string, typeof scans>();

  for (const s of scans) {
    if (!scansByEmail.has(s.emailId)) scansByEmail.set(s.emailId, []);
    scansByEmail.get(s.emailId)!.push(s);
  }

  let data = rows.map((r) => ({
    ...publicEmail(r),
    scanResults: scansByEmail.get(r.id) ?? [],
  }));

  if (auth.isApiKey) {
    // NEVER expose unscanned email content to an MCP consumer. Drop any
    // email whose scan has not completed (holding status OR no persisted
    // scan results). Subject/sender are scanned too, so the whole record
    // is withheld rather than just the body.
    const metadata = await attachmentRepository.listMetadata(rows.map(r => r.id));
    const byEmail = new Map<string, typeof metadata>();
    for (const att of metadata) {
      if (!byEmail.has(att.emailId)) byEmail.set(att.emailId, []);
      byEmail.get(att.emailId)!.push(att);
    }
    data = data.filter(r => isEmailScanned(r, r.scanResults, byEmail.get(r.id)));
    // Quarantined emails were flagged by LLM Guard / ClamAV and therefore
    // carry a prompt-injection (or other LLM-threat) payload in the
    // subject/body/html. Redact those fields before exposing to an MCP
    // consumer so the payload cannot enter the agent's context window.
    // Metadata (sender, date, scan verdict, risk score) is preserved.
    data = data.map((r) =>
      shouldRedactForMcp(r, r.scanResults)
        ? redactQuarantinedForMcp(r)
        : r,
    );
  }
  return data;
}

// GET /api/emails/inbox  (optional `since` / `until` ISO 8601 date range)
emailRoutes.get('/inbox', async (c) => {
  const auth = c.get('auth');
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const filter = {
    since: parseDateQuery(c.req.query('since'), 'since'),
    until: parseDateQuery(c.req.query('until'), 'until'),
  };
  const rows = await emailRepository.listByUserStatus(auth.user.id, 'inbox', limit, offset, filter);
  const data = await finalizeList(auth, rows);
  const body: ApiResponse<typeof data> = { success: true, data };
  return c.json(body);
});

// GET /api/emails/scanning  (web UI only — MCP consumers never see this)
emailRoutes.get('/scanning', async (c) => {
  const auth = c.get('auth');
  if (auth.isApiKey) {
    // MCP consumers must never see emails that are still being scanned.
    const body: ApiResponse<never[]> = { success: true, data: [] };
    return c.json(body);
  }
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const filter = {
    since: parseDateQuery(c.req.query('since'), 'since'),
    until: parseDateQuery(c.req.query('until'), 'until'),
  };
  const rows = await emailRepository.listByUserStatus(auth.user.id, 'scanning', limit, offset, filter);
  const data = await finalizeList(auth, rows);
  const body: ApiResponse<typeof data> = { success: true, data };
  return c.json(body);
});

// GET /api/emails/sent  (optional `since` / `until` ISO 8601 date range)
emailRoutes.get('/sent', async (c) => {
  const auth = c.get('auth');
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const filter = {
    since: parseDateQuery(c.req.query('since'), 'since'),
    until: parseDateQuery(c.req.query('until'), 'until'),
  };
  const rows = await emailRepository.listByUserStatus(auth.user.id, 'sent', limit, offset, filter);
  const data = await finalizeList(auth, rows);
  const body: ApiResponse<typeof data> = { success: true, data };
  return c.json(body);
});

// GET /api/emails/pending  (web UI only — MCP consumers never see this)
emailRoutes.get('/pending', async (c) => {
  const auth = c.get('auth');
  if (auth.isApiKey) {
    const body: ApiResponse<never[]> = { success: true, data: [] };
    return c.json(body);
  }
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const filter = {
    since: parseDateQuery(c.req.query('since'), 'since'),
    until: parseDateQuery(c.req.query('until'), 'until'),
  };
  const rows = await emailRepository.listByUserStatus(auth.user.id, 'pending', limit, offset, filter);
  const data = await finalizeList(auth, rows);
  const body: ApiResponse<typeof data> = { success: true, data };
  return c.json(body);
});

// GET /api/emails/spam  (optional `since` / `until` ISO 8601 date range)
emailRoutes.get('/spam', async (c) => {
  const auth = c.get('auth');
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const filter = {
    since: parseDateQuery(c.req.query('since'), 'since'),
    until: parseDateQuery(c.req.query('until'), 'until'),
  };
  const rows = await emailRepository.listByUserStatus(auth.user.id, 'spam', limit, offset, filter);
  const data = await finalizeList(auth, rows);
  const body: ApiResponse<typeof data> = { success: true, data };
  return c.json(body);
});

// GET /api/emails/quarantine  (optional `since` / `until` ISO 8601 date range)
emailRoutes.get('/quarantine', async (c) => {
  const auth = c.get('auth');
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const filter = {
    since: parseDateQuery(c.req.query('since'), 'since'),
    until: parseDateQuery(c.req.query('until'), 'until'),
  };
  const rows = await emailRepository.listByUserStatus(auth.user.id, 'quarantine', limit, offset, filter);
  const data = await finalizeList(auth, rows);
  const body: ApiResponse<typeof data> = { success: true, data };
  return c.json(body);
});

// GET /api/emails/search
//
// Case-insensitive subject/body substring search across the caller's
// mailbox, optionally scoped to a single `status` and/or narrowed by a
// `since`/`until` received-at ISO 8601 date range. All filters combine
// with AND; any filter may be omitted. Registered before `/:id` so the
// literal `search` segment is not captured as an email id.
//
// Text matching uses SQL LIKE wildcards: `%` matches any sequence of
// characters and `_` matches any single character. They are interpreted
// as wildcards, not literals (e.g. `50%` also matches `500`). There is
// no regex support.
//
// The same MCP safety rules as the status-bucket listings apply: for an
// API-key (MCP) caller, unscanned emails are dropped and quarantined
// (or scanner-failed) content is redacted — so a subject/body match
// can never surface an unanalyzed prompt-injection payload.
emailRoutes.get('/search', async (c) => {
  const auth = c.get('auth');
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);

  const statusQuery = c.req.query('status');
  let statuses: EmailStatus[] | undefined;
  if (statusQuery !== undefined && statusQuery !== '') {
    if (!isEmailStatus(statusQuery)) {
      throw new HTTPException(400, {
        message: `Invalid status filter: ${statusQuery}`,
      });
    }
    statuses = [statusQuery];
  }

  const rows = await emailRepository.searchByUser(
    auth.user.id,
    {
      statuses,
      since: parseDateQuery(c.req.query('since'), 'since'),
      until: parseDateQuery(c.req.query('until'), 'until'),
      subjectLike: c.req.query('subject') ?? undefined,
      bodyLike: c.req.query('body') ?? undefined,
    },
    limit,
    offset,
  );
  const data = await finalizeList(auth, rows);
  const body: ApiResponse<typeof data> = { success: true, data };
  return c.json(body);
});

// GET /api/emails/:id
emailRoutes.get('/:id', async (c) => {
  const auth = c.get('auth');
  const email = await emailRepository.findById(c.req.param('id'));
  if (!email) throw new HTTPException(404, { message: 'Email not found' });
  if (email.userId !== auth.user.id) throw new HTTPException(403, { message: 'Forbidden' });

  const scans = await scanResultRepository.listByEmail(email.id);
  const attachments = await attachmentRepository.listMetadata([email.id]);

  // MCP consumers must never receive unscanned email content.
  if (auth.isApiKey && !isEmailScanned(email, scans, attachments)) {
    throw new HTTPException(403, {
      message:
        'Email is still being scanned and is not yet available. Please try again once scanning completes.',
    });
  }

  // Quarantined emails carry the very prompt-injection payload LLM Guard
  // flagged; redact it before exposing to an MCP consumer. Metadata the
  // agent legitimately needs (sender, date, scan verdict, risk score) is
  // preserved so the user can still see *that* an email was quarantined
  // and why, without reading the injection itself.
  const payload = { ...publicEmail(email), scanResults: scans, attachments };
  const data = auth.isApiKey && shouldRedactForMcp(email, scans)
    ? redactQuarantinedForMcp(payload)
    : payload;
  const body: ApiResponse<typeof data> = { success: true, data };
  return c.json(body);
});

// DELETE /api/emails/:id
emailRoutes.delete('/:id', async (c) => {
  const auth = c.get('auth');
  const email = await emailRepository.findById(c.req.param('id'));
  if (!email) throw new HTTPException(404, { message: 'Email not found' });
  if (email.userId !== auth.user.id) throw new HTTPException(403, { message: 'Forbidden' });

  await emailRepository.delete(email.id);
  const body: ApiResponse<null> = { success: true, data: null };
  return c.json(body);
});

// POST /api/emails/:id/move-to-inbox
// Manually release a quarantined (or spam) email back into the inbox.
//
// Security note: this does NOT clear the scan results that originally
// flagged the email, so an LLM Guard / ClamAV failure stays on the
// record. The MCP layer's `shouldRedactForMcp` helper redacts content
// for any email with a security-scanner failure regardless of its
// current status, so a manually-released quarantined email is still
// content-redacted for MCP consumers — only the web UI (JWT caller)
// sees the original subject/body after the move.
emailRoutes.post('/:id/move-to-inbox', async (c) => {
  const auth = c.get('auth');
  const email = await emailRepository.findById(c.req.param('id'));
  if (!email) throw new HTTPException(404, { message: 'Email not found' });
  if (email.userId !== auth.user.id) throw new HTTPException(403, { message: 'Forbidden' });

  // Only allow releasing emails that were held back by security scans.
  // An email already in the inbox, or in flight (pending/scanning), or
  // already delivered (sent) cannot be "moved to inbox".
  const releasable: EmailStatus[] = ['quarantine', 'spam'];
  if (!releasable.includes(email.status)) {
    throw new HTTPException(409, {
      message: `Only quarantined or spam emails can be moved to the inbox (this email is ${email.status}).`,
    });
  }

  const updated = await emailRepository.updateStatus(email.id, 'inbox');
  // A release is not a new security verdict. Never return the raw row to an agent.
  if (!updated) throw new HTTPException(404, { message: 'Email not found' });
  const data = auth.isApiKey ? { id: updated.id, status: updated.status } : publicEmail(updated);
  const body: ApiResponse<typeof data> = { success: true, data };
  return c.json(body);
});

// POST /api/emails/send
emailRoutes.post('/send', async (c) => {
  const auth = c.get('auth');
  const parsed = sendEmailSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    throw new HTTPException(400, { message: parsed.error.issues[0]?.message ?? 'Invalid input' });
  }
  const { to, subject, body, bodyHtml, inReplyTo, attachments } = parsed.data;

  // --- Enforce sending limits (tier-based) -----------------------------
  const verified = !!auth.user.emailVerifiedAt;
  if (!verified) {
    const sentLifetime = await emailRepository.countOutboundByUser(auth.user.id);
    if (sentLifetime >= UNVERIFIED_LIFETIME_LIMIT) {
      throw new HTTPException(403, {
        message:
          `You have reached the ${UNVERIFIED_LIFETIME_LIMIT}-email sending limit for unverified accounts. ` +
          'Verify your email address to send up to your plan’s daily limit.',
      });
    }
  }

  const tier = tierOf(auth.user);
  const sentToday = await emailRepository.countByUser(
    auth.user.id,
    startOfTodayUtc(),
  );
  if (sentToday >= tier.dailyLimit) {
    throw new HTTPException(429, {
      message: `Daily email limit (${tier.dailyLimit} emails/day on the ${tier.name} plan, sent + received) reached. Try again tomorrow.`,
    });
  }
  if (tier.monthlyLimit !== null) {
    const sentThisMonth = await emailRepository.countByUser(
      auth.user.id,
      startOfMonthUtc(),
    );
    if (sentThisMonth >= tier.monthlyLimit) {
      throw new HTTPException(429, {
        message: `Monthly email limit (${tier.monthlyLimit} emails/month on the ${tier.name} plan, sent + received) reached. Upgrade your plan to send more.`,
      });
    }
  }

  // Create the email with 'pending' status — will become 'sent' after scan+delivery.
  const email = await emailRepository.create({
    userId: auth.user.id,
    from: auth.user.customEmail,
    to,
    subject,
    body,
    bodyHtml,
    status: 'pending',
    inReplyTo,
    threadId: inReplyTo ?? uuid(),
    attachments,
  });

  const body2: ApiResponse<{ id: string; status: string; smtpConfigured: boolean }> = {
    success: true,
    data: { id: email!.id, status: 'pending', smtpConfigured: isSmtpConfigured() },
  };
  return c.json(body2, 201);
});
