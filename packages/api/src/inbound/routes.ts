/**
 * Inbound email endpoint — internal only.
 *
 * Called by the `smtp-server` package (or any external mail ingress)
 * after it has parsed a received message. Resolves each recipient to a
 * user via their custom email address, creates an `Email` row, and
 * enqueues it for the security processing pipeline.
 *
 * Protected by `INTERNAL_API_KEY` (header `x-internal-key`).
 */
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { receiveMail } from './receive';

export const inboundRoutes = new Hono();

const MAX_ATTACHMENT_BYTES = Number(process.env.MAX_ATTACHMENT_SIZE_MB ?? 25) * 1024 * 1024;
// Base64 encoding expands bytes by ~4/3, so allow ~137% of the raw cap.
const MAX_ATTACHMENT_B64 = Math.ceil(MAX_ATTACHMENT_BYTES * 1.37);

const inboundAttachmentSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.string().min(1).max(127).default('application/octet-stream'),
  size: z.number().int().min(0).max(MAX_ATTACHMENT_BYTES),
  content: z.string().max(MAX_ATTACHMENT_B64), // Base64-encoded bytes
});

const inboundSchema = z.object({
  from: z.string().email(),
  to: z.array(z.string().email()).min(1).max(50),
  subject: z.string().max(500).default(''),
  body: z.string().max(500_000).default(''),
  bodyHtml: z.string().max(1_000_000).optional(),
  inReplyTo: z.string().max(500).optional(),
  messageId: z.string().max(500).optional(),
  attachments: z.array(inboundAttachmentSchema).max(50).default([]),
});

/** Simple internal-key guard. */
inboundRoutes.use('*', async (c, next) => {
  const internalKey = process.env.INTERNAL_API_KEY ?? '';
  if (!internalKey) {
    throw new HTTPException(503, { message: 'INTERNAL_API_KEY not configured' });
  }
  const key = c.req.header('x-internal-key');
  if (key !== internalKey) {
    throw new HTTPException(401, { message: 'Invalid internal key' });
  }
  await next();
});

// POST /api/inbound
inboundRoutes.post('/', async (c) => {
  const parsed = inboundSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    throw new HTTPException(400, { message: parsed.error.issues[0]?.message ?? 'Invalid input' });
  }
  const { messageId, inReplyTo, ...message } = parsed.data;
  const data = await receiveMail({ ...message, externalMessageId: messageId, replyToMessageId: inReplyTo });
  return c.json({ success: true, data }, 202);
});
