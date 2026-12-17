/**
 * Postgres is the queue. A mail row and its attachments commit together.
 * Pending/scanning rows remain discoverable until a terminal status commits,
 * even if a worker dies or a producer stops immediately after committing.
 */
import { and, asc, eq, inArray, lte, sql } from 'drizzle-orm';
import type { EmailStatus, ScanResult } from '@guardmail/shared';
import { db, emails, scanResults } from '../db';

export type Claim = typeof emails.$inferSelect;
export const MAX_ATTEMPTS = 6;

// processingAttempts also fences stale workers after a lease expires.
function ownsClaim(claim: Claim) {
  return and(
    eq(emails.id, claim.id),
    eq(emails.status, claim.status),
    eq(emails.processingAttempts, claim.processingAttempts),
  );
}

export const emailQueue = {
  async claim(id?: string): Promise<Claim | undefined> {
    return db.transaction(async tx => {
      const [next] = await tx.select({ id: emails.id }).from(emails)
        .where(and(
          inArray(emails.status, ['pending', 'scanning']),
          lte(emails.processAfter, sql`now()`),
          id ? eq(emails.id, id) : undefined,
        ))
        .orderBy(asc(emails.processAfter), asc(emails.createdAt))
        .limit(1).for('update', { skipLocked: true });
      if (!next) return;
      const [claim] = await tx.update(emails).set({
        // A legacy outbound row with scans could already have been sent
        // without an idempotency key. Persist the hold, even across crashes.
        processingAttempts: sql`case when ${emails.processingAttempts} = 0
            and ${emails.status} = 'pending'
            and exists (select 1 from scan_results where email_id = ${emails.id})
          then ${MAX_ATTEMPTS + 1} else ${emails.processingAttempts} + 1 end`,
        processAfter: sql`now() + interval '10 minutes'`,
      }).where(eq(emails.id, next.id)).returning();
      return claim;
    });
  },

  // Resend retains keys for 24h. Never replay ambiguous sends past that
  // window. Leave a safety margin for time spent contacting the provider.
  async canDeliver(claim: Claim): Promise<boolean> {
    const [current] = await db.select({ id: emails.id }).from(emails)
      .where(and(
        ownsClaim(claim),
        eq(emails.status, 'pending'),
        sql`${emails.processAfter} > now()`,
        sql`${emails.createdAt} > now() - interval '23 hours'`,
      ));
    return !!current;
  },

  // A null status requests a retry. Replace partial or stale scan sets
  // atomically with the status so neither can be mistaken for completion.
  async finish(claim: Claim, status: EmailStatus | null, results: Omit<ScanResult, 'id'>[] = []) {
    const retry = !status && claim.processingAttempts < MAX_ATTEMPTS;
    const delaySeconds = 15 * 2 ** (claim.processingAttempts - 1);
    return db.transaction(async tx => {
      const [updated] = await tx.update(emails).set(retry
        ? { processAfter: sql`now() + ${delaySeconds} * interval '1 second'` }
        : { status: status ?? 'quarantine' })
        .where(ownsClaim(claim)).returning({ id: emails.id });
      if (!updated) return false;
      if (results.length) {
        await tx.delete(scanResults).where(eq(scanResults.emailId, claim.id));
        await tx.insert(scanResults).values(results);
      }
      return true;
    });
  },
};
