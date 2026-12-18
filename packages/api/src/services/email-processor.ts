/**
 * Email processing pipeline.
 *
 * For each queued email:
 *   - Inbound emails (from SMTP/webhook): LLM Guard scan (full JSON), ClamAV, spam filter, route.
 *   - Outbound emails (from API send): LLM Guard scan (full JSON), deliver via Resend API.
 *
 * Scan results are persisted for auditing.
 */
import type { EmailStatus, ScanResult, ScanVerdict } from '@guardmail/shared';
import { applyBrandingFooter, effectiveTierOf } from '@guardmail/shared';
import { attachmentRepository, spamFilterConfigRepository, userRepository } from '../db';
import { llmGuardClient, toScanResult as llmToScanResult } from './llm-guard';
import { clamavClient, toScanResult as clamToScanResult, type ClamavOutcome } from './clamav';
import { evaluateSpam, withEmailId } from './spam-filter';
import { emailQueue, MAX_ATTEMPTS, type Claim } from './email-queue';
import { deliverEmail } from './smtp-relay';
import { shouldForwardToAdmin, forwardToAdmin } from './admin-forward';

/** Scan exactly the bytes we can later deliver. Never dereference a signed
 * provider URL in a worker or treat missing bytes as a clean attachment. */
async function scanAttachment(att: {
  size: number;
  storagePath?: string | null;
  content?: string | null;
}): Promise<ClamavOutcome> {
  if (att.content != null) {
    const bytes = Buffer.from(att.content, 'base64');
    // Buffer.from silently ignores invalid Base64 characters.
    if (bytes.toString('base64') !== att.content || bytes.length !== att.size) {
      return { passed: false, riskScore: 1, details: 'Invalid attachment encoding or size' };
    }
    return clamavClient.scanBuffer(bytes);
  }
  if (att.storagePath && !/^https?:\/\//i.test(att.storagePath)) {
    return clamavClient.scanFile(att.storagePath, att.size);
  }
  return { passed: false, pending: true, riskScore: 0, details: 'Attachment bytes unavailable — scan pending' };
}

export interface ProcessingOptions {
  pollIntervalMs?: number;
  shouldStop?: () => boolean;
}

function pickStatus(verdict: ScanVerdict): EmailStatus {
  switch (verdict) {
    case 'clean':
      return 'inbox';
    case 'spam':
      return 'spam';
    case 'llm-threat':
    case 'virus':
      return 'quarantine';
    case 'scan-pending':
      return 'scanning';
  }
}

export async function processEmail(emailId?: string): Promise<ScanVerdict | null> {
  const email = await emailQueue.claim(emailId);
  if (!email) return null;
  if (email.processingAttempts > MAX_ATTEMPTS) {
    // Exhausted leases or a pre-upgrade send with an ambiguous outcome.
    await emailQueue.finish(email, 'quarantine');
    return 'scan-pending';
  }
  try {
    return await processClaim(email);
  } catch {
    console.warn(`[processor] Processing interrupted for ${email.id} on attempt ${email.processingAttempts}`);
    await emailQueue.finish(email, null);
    return 'scan-pending';
  }
}

async function processClaim(email: Claim): Promise<ScanVerdict> {
  const isOutbound = email.status === 'pending';
  const scanResults: Omit<ScanResult, 'id'>[] = [];

  // --- 1. Load attachments ---------------------------------------------------
  // Preserve a deterministic Resend payload across attempts.
  const attachments = (await attachmentRepository.listByEmail(email.id))
    .sort((a, b) => a.id.localeCompare(b.id));

  // --- 2. LLM Guard scan — serialize the ENTIRE email to JSON ----------------
  // An explicit outbound opt-out permits delivery but never MCP access.
  let llm: Awaited<ReturnType<typeof llmGuardClient.scanEmail>>;
  let scanLlm = !isOutbound;
  if (isOutbound) {
    const owner = await userRepository.findById(email.userId);
    scanLlm = owner?.llmGuardOutboundEnabled !== false;
  }
  if (scanLlm) {
    llm = await llmGuardClient.scanEmail({
      from: email.from,
      to: email.to,
      subject: email.subject,
      body: email.body,
      bodyHtml: email.bodyHtml ?? undefined,
      attachments: attachments.map((a) => ({
        filename: a.filename,
        mimeType: a.mimeType,
        size: a.size,
      })),
    });
  } else {
    llm = {
      passed: false,
      disabled: true,
      riskScore: 0,
      details: 'Outbound LLM Guard scanning disabled by user setting',
      sanitizedText: '',
      results: {},
      riskScores: {},
      scannersUsed: [],
    };
  }
  scanResults.push(llmToScanResult(email.id, llm));
  const llmPassed = !scanLlm || llm.passed;
  let pending = !!llm.pending;

  // --- 3. Require a verdict for every attachment, in both directions.
  // Keep infected rows inaccessible so a restart cannot lose the evidence.
  let virusDetected = false;
  for (const att of attachments) {
    const outcome = await scanAttachment(att);
    scanResults.push({ ...clamToScanResult(email.id, outcome), attachmentId: att.id });
    if (outcome.pending) pending = true;
    else if (!outcome.passed) virusDetected = true;
  }

  // --- 4. Spam filter (inbound only) -----------------------------------------
  let spamVerdict: 'clean' | 'spam' = 'clean';
  if (!isOutbound) {
    const config = await spamFilterConfigRepository.findByUser(email.userId);
    if (config) {
      const cfg: import('@guardmail/shared').SpamFilterConfig = {
        userId: config.userId,
        enabled: config.enabled,
        sensitivity: config.sensitivity,
        allowlist: config.allowlist,
        blocklist: config.blocklist,
        keywordRules: config.keywordRules,
        blockContentTypes: config.blockContentTypes,
        updatedAt: config.updatedAt,
      };
      const result = withEmailId(
        evaluateSpam(cfg, { from: email.from, subject: email.subject, body: email.body }),
        email.id,
      );
      scanResults.push({
        ...result.scanResult,
        state: !config.enabled ? 'disabled' : result.outcome.passed ? 'clean' : 'failed',
      });
      if (!result.outcome.passed) spamVerdict = 'spam';
    }
  }

  // --- 5. Persist each scan set atomically with the outcome -----------------
  const finish = (status: EmailStatus | null) => emailQueue.finish(email, status, scanResults);

  // --- 6. Route / Deliver -----------------------------------------------------
  if (pending) {
    await finish(null);
    return 'scan-pending';
  }

  if (isOutbound) {
    if (!llmPassed) {
      await finish('quarantine');
      console.log(`[processor] Outbound email ${email.id} → quarantine (llm-threat)`);
      return 'llm-threat';
    }
    if (virusDetected) {
      // Never deliver an outbound message carrying malware — quarantine
      // the whole email so the sender can review it.
      await finish('quarantine');
      console.log(`[processor] Outbound email ${email.id} → quarantine (virus)`);
      return 'virus';
    }

    // Free-tier outbound emails carry the Guardmail branding footer.
    // Paid tiers remove it. The footer is appended AFTER scanning so it
    // never forms part of the user content evaluated by LLM Guard.
    const owner = await userRepository.findById(email.userId);
    const tier = effectiveTierOf(owner ?? { tier: 'free' });
    const { text, html } = applyBrandingFooter(
      email.body,
      email.bodyHtml ?? undefined,
      tier,
    );

    // All outbound attachments must have captured bytes to send to Resend.
    if (attachments.some(a => a.content == null)) {
      await finish('quarantine');
      return 'scan-pending';
    }
    const resendAttachments = attachments.map((a) => ({
      filename: a.filename,
      content: a.content!,
      content_type: a.mimeType,
    }));

    if (!await emailQueue.canDeliver(email)) {
      await finish('quarantine');
      return 'scan-pending';
    }
    const delivery = await deliverEmail({
      idempotencyKey: `outbound/${email.id}`,
      from: email.from,
      to: email.to,
      subject: email.subject,
      text,
      html: html ?? undefined,
      attachments: resendAttachments.length > 0 ? resendAttachments : undefined,
    });

    if (!delivery.delivered) {
      await finish(delivery.retryable ? null : 'quarantine');
      return 'scan-pending';
    }
    await finish('sent');
    return 'clean';
  }

  // Inbound: route based on scan verdict.
  let verdict: ScanVerdict = 'clean';
  if (!llmPassed) verdict = 'llm-threat';
  else if (virusDetected) verdict = 'virus';
  else if (spamVerdict === 'spam') verdict = 'spam';

  const finalStatus = pickStatus(verdict);
  if (!await finish(finalStatus)) return 'scan-pending';
  console.log(`[processor] Inbound email ${email.id} → ${finalStatus} (${verdict})`);

  // --- 7. Admin forwarding -------------------------------------------------
  // Forward a copy to the admin email when the email was received at one
  // of the configured support mailbox addresses (e.g. help@aiguard.email).
  // Triggered by the *recipient*, not the sender. Done after routing so the
  // original is persisted first; forwarding is best-effort and never blocks.
  if (verdict === 'clean' && shouldForwardToAdmin(email.to)) {
    const copy = await forwardToAdmin({
      idempotencyKey: `admin-copy/${email.id}`,
      from: email.from,
      to: email.to,
      subject: email.subject,
      body: email.body,
      bodyHtml: email.bodyHtml ?? undefined,
    }).catch(() => null);
    if (!copy?.forwarded) console.warn(`[processor] Admin forward failed for ${email.id}`);
  }

  return verdict;
}

export async function startWorker(opts: ProcessingOptions = {}): Promise<void> {
  const pollInterval = opts.pollIntervalMs ?? 1_000;
  console.log('[worker] Email processing worker started');
  while (!opts.shouldStop?.()) {
    try {
      if (await processEmail()) continue;
    } catch {
      // A transient database failure must not terminate the consumer.
      console.warn('[worker] Queue unavailable, retrying');
    }
    await new Promise(resolve => setTimeout(resolve, pollInterval));
  }
  console.log('[worker] Stopped');
}
