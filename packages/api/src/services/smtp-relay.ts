/**
 * Outbound email delivery via Resend HTTP API.
 *
 * SMTP_PASS contains the Resend credential.
 */

const RESEND_API_URL = 'https://api.resend.com/emails';

export interface ResendAttachment {
  filename: string;
  content: string; // Base64-encoded bytes
  content_type?: string;
}

export interface SendOptions {
  from: string;
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  inReplyTo?: string;
  idempotencyKey?: string;
  attachments?: ResendAttachment[];
}

export async function deliverEmail(opts: SendOptions): Promise<{ delivered: boolean; messageId?: string; error?: string; retryable?: boolean }> {
  const apiKey = process.env.SMTP_PASS;
  if (!apiKey) {
    console.log('[smtp-relay] No SMTP_PASS configured — email stored but not delivered');
    return { delivered: false, error: 'SMTP relay not configured' };
  }

  const from = process.env.SMTP_FROM ?? opts.from;
  const to = Array.isArray(opts.to) ? opts.to : [opts.to];

  try {
    const res = await fetch(RESEND_API_URL, {
      method: 'POST',
      signal: AbortSignal.timeout(30_000),
      headers: {
        'authorization': `Bearer ${apiKey}`,
        'content-type': 'application/json',
        ...(opts.idempotencyKey ? { 'Idempotency-Key': opts.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from,
        to,
        subject: opts.subject,
        text: opts.text,
        html: opts.html,
        reply_to: opts.from,
        // Resend `attachments`: array of { filename, content (Base64),
        // content_type? }. Max 40MB per email after Base64 encoding.
        // See https://resend.com/docs/dashboard/emails/attachments
        attachments: opts.attachments,
      }),
    });

    if (!res.ok) {
      console.warn(`[smtp-relay] Resend API returned ${res.status}`);
      return {
        delivered: false,
        error: `Resend API returned ${res.status}`,
        retryable: [408, 409, 429].includes(res.status) || res.status >= 500,
      };
    }

    const data = await res.json() as { id?: string };
    if (!data.id) return { delivered: false, retryable: true, error: 'Missing delivery confirmation' };
    return { delivered: true, messageId: data.id };
  } catch {
    console.warn('[smtp-relay] Delivery confirmation unavailable');
    return { delivered: false, retryable: true, error: 'Delivery confirmation unavailable' };
  }
}

export function isSmtpConfigured(): boolean {
  return !!process.env.SMTP_PASS;
}
