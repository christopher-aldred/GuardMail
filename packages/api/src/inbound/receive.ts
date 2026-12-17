import { createHash } from 'node:crypto';
import { HTTPException } from 'hono/http-exception';
import { emailRepository, userRepository } from '../db';
import { forwardToAdmin, getAdminForwardEmail, shouldForwardToAdmin } from '../services/admin-forward';
import { llmGuardClient } from '../services/llm-guard';
import { isReservedCustomEmail } from '../services/reserved-addresses';

type InboundMessage = Omit<Parameters<typeof emailRepository.receive>[0], 'recipients'> & {
  to: string[];
};

export async function receiveMail({ to, ...message }: InboundMessage) {
  const rejected: string[] = [];
  const forwarded: string[] = [];
  const recipients: Array<{ address: string; userId: string }> = [];
  const addresses = new Set(to.map(value => (value.match(/<([^>]+)>/)?.[1] ?? value).trim().toLowerCase()));

  // Relay before committing local copies. A temporary relay failure must
  // not leave local duplicates when an SMTP client retries the whole DATA.
  const localDomain = (process.env.EMAIL_DOMAIN ?? 'mydomain.com').toLowerCase();
  for (const address of addresses) {
    if (isReservedCustomEmail(address) && getAdminForwardEmail() &&
        (address.endsWith(`@${localDomain}`) || shouldForwardToAdmin([address]))) {
      // Reserved mailboxes have no owner and therefore no worker job.
      // Inspect exactly the fields forwarded, without forwarding attachments.
      const { from, subject, body, bodyHtml } = message;
      const forward = { from, to: [address], subject, body, bodyHtml };
      const verdict = await llmGuardClient.scanEmail(forward);
      if (verdict.pending) {
        throw new HTTPException(503, { message: 'Forwarding scan temporarily unavailable' });
      }
      if (!verdict.passed) {
        rejected.push(address);
        continue;
      }
      const key = message.providerId ?? message.externalMessageId;
      const idempotencyKey = key ? createHash('sha256')
        .update(JSON.stringify(['forward', key, forward]))
        .digest('hex') : undefined;
      const result = await forwardToAdmin({ ...forward, idempotencyKey }).catch(() => null);
      if (!result?.forwarded) {
        console.warn('[inbound] Support forwarding temporarily unavailable');
        throw new HTTPException(503, { message: 'Forwarding temporarily unavailable' });
      }
      forwarded.push(address);
      continue;
    }
    const user = await userRepository.findByCustomEmail(address);
    if (user) recipients.push({ userId: user.id, address });
    else rejected.push(address);
  }
  const created = recipients.length ? await emailRepository.receive({ ...message, recipients }) : [];
  console.log(`[inbound] created=${created.length} forwarded=${forwarded.length} rejected=${rejected.length}`);
  return { created, forwarded, rejected };
}
