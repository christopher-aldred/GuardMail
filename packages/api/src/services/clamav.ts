/** ClamAV INSTREAM client. Only an explicit clean verdict permits delivery. */
import 'dotenv/config';
import { stat } from 'node:fs/promises';
import clamd from 'clamdjs';
import type { ScanResult } from '@guardmail/shared';

const CLAMAV_HOST = process.env.CLAMAV_HOST ?? 'localhost';
const CLAMAV_PORT = Number(process.env.CLAMAV_PORT ?? 3310);
const MAX_SIZE_MB = Number(process.env.MAX_ATTACHMENT_SIZE_MB ?? 25);
const TIMEOUT_MS = Number(process.env.CLAMAV_TIMEOUT_MS ?? 30_000);

export interface ClamavOutcome {
  passed: boolean;
  pending?: boolean;
  riskScore: number;
  details: string;
  virusName?: string;
}

const unavailable: ClamavOutcome = {
  passed: false, pending: true, riskScore: 0, details: 'ClamAV unavailable — attachment scan pending',
};
const tooLarge: ClamavOutcome = {
  passed: false, riskScore: 1, details: `Attachment exceeds max size of ${MAX_SIZE_MB} MB`,
};

// clamdjs clears its connection timer on the first byte of a response.
// Also bound the full operation in case the daemon stalls mid-reply.
async function withTimeout<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('ClamAV timeout')), TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function scan(request: () => Promise<string>): Promise<ClamavOutcome> {
  try {
    const reply = (await withTimeout(request())).replace(/\0+$/, '').trim();
    if (/^stream: +OK$/i.test(reply)) {
      return { passed: true, riskScore: 0, details: 'No viruses detected' };
    }
    const found = /^stream: +(.+) FOUND$/i.exec(reply);
    if (found) {
      const virusName = found[1];
      return { passed: false, riskScore: 1, details: `Virus detected: ${virusName}`, virusName };
    }
  } catch {
    // Retry through the durable email worker, with no message data in logs.
  }
  return unavailable;
}

export const clamavClient = {
  scanner: clamd.createScanner(CLAMAV_HOST, CLAMAV_PORT),

  async isHealthy(): Promise<boolean> {
    try {
      return await withTimeout(clamd.ping(CLAMAV_HOST, CLAMAV_PORT, TIMEOUT_MS));
    } catch {
      return false;
    }
  },

  async scanFile(filePath: string, size: number): Promise<ClamavOutcome> {
    if (size > MAX_SIZE_MB * 1024 * 1024) return tooLarge;
    const file = await stat(filePath).catch(() => null);
    if (!file?.isFile()) {
      return { ...unavailable, details: 'Attachment bytes unavailable — scan pending' };
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) return tooLarge;
    return scan(() => this.scanner.scanFile(filePath, TIMEOUT_MS));
  },

  async scanBuffer(buf: Buffer): Promise<ClamavOutcome> {
    if (buf.length > MAX_SIZE_MB * 1024 * 1024) return tooLarge;
    return scan(() => this.scanner.scanBuffer(buf, TIMEOUT_MS));
  },
};

export function toScanResult(
  emailId: string,
  outcome: ClamavOutcome,
): Omit<ScanResult, 'id'> {
  return {
    emailId,
    scanner: 'clamav',
    passed: outcome.passed,
    state: outcome.pending ? 'pending' : outcome.passed ? 'clean' : 'failed',
    riskScore: outcome.riskScore,
    details: outcome.details,
    scannedAt: new Date(),
  };
}
