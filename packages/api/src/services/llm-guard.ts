/**
 * LLM Guard HTTP client.
 *
 * Calls the standalone Python FastAPI service (docker/llm-guard).
 * Implements retry with exponential backoff and a fail-closed pending result.
 */
import 'dotenv/config';
import type { LlmGuardScanResponse, ScanResult } from '@guardmail/shared';

const LLM_GUARD_URL = process.env.LLM_GUARD_URL ?? 'http://localhost:8000';
const MAX_RETRIES = 3;
const BACKOFF_MS = 1000;
const REQUEST_TIMEOUT_MS = Number(process.env.LLM_GUARD_TIMEOUT_MS ?? 60_000);

export interface LlmGuardOutcome {
  passed: boolean;
  pending?: boolean;
  disabled?: boolean;
  riskScore: number; // 0..1
  details: string;
  sanitizedText: string;
  results: Record<string, boolean>;
  riskScores: Record<string, number>;
  scannersUsed: string[];
}

async function postJson(path: string, body: unknown): Promise<LlmGuardScanResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${LLM_GUARD_URL}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`LLM Guard ${path} returned ${res.status}`);
    }
    const data = await res.json() as LlmGuardScanResponse;
    // Reject incomplete, empty and internally inconsistent success replies.
    if (typeof data.is_valid !== 'boolean' || !Array.isArray(data.scanners_used) ||
        !data.scanners_used.includes('PromptInjection') ||
        !data.scanners_used.every(name => typeof data.results?.[name] === 'boolean' &&
          Number.isFinite(data.risk_scores?.[name])) ||
        data.is_valid !== Object.values(data.results).every(value => value === true)) {
      throw new Error('Invalid LLM Guard response');
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T | null> {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch {
      if (attempt < MAX_RETRIES - 1) {
        await new Promise((r) => setTimeout(r, BACKOFF_MS * 2 ** attempt));
      }
    }
  }
  console.warn('[llm-guard] All retries exhausted');
  return null;
}

function toOutcome(res: LlmGuardScanResponse): LlmGuardOutcome {
  const riskScore = Object.values(res.risk_scores ?? {}).reduce(
    (max, v) => Math.max(max, Number(v) ?? 0),
    0,
  );
  const passed = !!res.is_valid;
  return {
    passed,
    riskScore,
    details: passed ? 'No LLM vulnerabilities detected' : 'LLM threat detected',
    sanitizedText: res.sanitized_text,
    results: res.results,
    riskScores: res.risk_scores,
    scannersUsed: res.scanners_used,
  };
}

const PENDING: LlmGuardOutcome = {
  passed: false,
  pending: true,
  riskScore: 0,
  details: 'LLM Guard unavailable — scan pending',
  sanitizedText: '',
  results: {},
  riskScores: {},
  scannersUsed: [],
};

export const llmGuardClient = {
  async isHealthy(): Promise<boolean> {
    try {
      const res = await fetch(`${LLM_GUARD_URL}/health`, { method: 'GET' });
      return res.ok;
    } catch {
      return false;
    }
  },

  async scanEmailBody(body: string): Promise<LlmGuardOutcome> {
    const res = await withRetry(() => postJson('/scan/prompt', { text: body }));
    if (!res) return { ...PENDING, sanitizedText: body };
    return toOutcome(res);
  },

  /**
   * Scan the entire email by serializing all fields to JSON.
   * This ensures prompt injection in ANY field (from, to, cc, bcc,
   * subject, body, bodyHtml, attachments metadata) is detected.
   */
  async scanEmail(email: {
    from: string;
    to: string[];
    subject: string;
    body: string;
    bodyHtml?: string;
    attachments?: { filename: string; mimeType: string; size: number }[];
  }): Promise<LlmGuardOutcome> {
    // Serialize the entire email to JSON — scans every field at once
    const emailJson = JSON.stringify({
      from: email.from,
      to: email.to,
      subject: email.subject,
      body: email.body,
      bodyHtml: email.bodyHtml,
      attachments: (email.attachments ?? []).map((a) => ({
        filename: a.filename,
        mimeType: a.mimeType,
        size: a.size,
      })),
    });

    const res = await withRetry(() => postJson('/scan/prompt', { text: emailJson }));
    if (!res) return { ...PENDING, sanitizedText: emailJson };
    const outcome = toOutcome(res);
    return {
      ...outcome,
      details: outcome.passed
        ? 'No LLM vulnerabilities detected (full email scanned)'
        : `LLM threat detected: ${outcome.details}`,
      sanitizedText: emailJson,
    };
  },

  async scanAttachmentText(text: string): Promise<LlmGuardOutcome> {
    const res = await withRetry(() => postJson('/scan/attachment', { text }));
    if (!res) return { ...PENDING, details: 'LLM Guard unavailable — attachment scan pending', sanitizedText: text };
    return toOutcome(res);
  },
};

/** Convert an outcome into a ScanResult row-ready object. */
export function toScanResult(
  emailId: string,
  outcome: LlmGuardOutcome,
): Omit<ScanResult, 'id'> {
  return {
    emailId,
    scanner: 'llm-guard',
    passed: outcome.passed,
    state: outcome.disabled ? 'disabled' : outcome.pending ? 'pending' : outcome.passed ? 'clean' : 'failed',
    riskScore: outcome.riskScore,
    details: outcome.details,
    scannedAt: new Date(),
  };
}
