/**
 * Lightweight in-process scheduler for periodic jobs.
 *
 * Currently drives a single job: the monthly referral-scheme reminder,
 * sent to every verified Free-tier user on the 1st of each month (UTC).
 *
 * Idempotency: a Redis key records the last month the reminder ran for
 * (e.g. "2026-07"). The tick only fires when the current UTC day-of-month
 * matches `REFERRAL_REMINDER_DAY_OF_MONTH` (default 1) AND the stored
 * marker differs from the current month. This survives process restarts
 * and redeploys on the 1st without double-sending. If Redis is unavailable
 * the job is skipped (best-effort) rather than risking duplicates.
 *
 * The scheduler is cheap to run: a single conditional Redis SET per tick. The tick
 * interval is hourly so a deploy at any time on the 1st catches the run
 * within an hour.
 */
import Redis from 'ioredis';
import { sendReferralReminders } from './referral';

const TICK_INTERVAL_MS = Number(process.env.SCHEDULER_TICK_INTERVAL_MS ?? 60 * 60 * 1000);
const REMINDER_DAY = Number(process.env.REFERRAL_REMINDER_DAY_OF_MONTH ?? 1);
const REMINDER_ENABLED = process.env.REFERRAL_REMINDER_ENABLED !== '0';
const redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
});
redis.on('error', () => console.error('[scheduler] Redis unavailable'));

let timer: NodeJS.Timeout | null = null;

/** "YYYY-MM" for the current UTC month. */
function currentMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/**
 * Run one scheduler tick. Exported so tests can exercise the guard
 * logic without waiting on the interval. Idempotent via the Redis
 * marker: only fires when the UTC day-of-month matches
 * `REFERRAL_REMINDER_DAY_OF_MONTH` AND the marker differs from the
 * current month.
 */
export async function runReminderTick(): Promise<void> {
  if (!REMINDER_ENABLED) return;
  const now = new Date();
  if (now.getUTCDate() !== REMINDER_DAY) return;
  const month = currentMonth();
  try {
    if (await redis.get('guardmail:referral-reminder:last-month') === month) return;
    // Claim the month atomically across replicas before sending any mail.
    const claimed = await redis.set(`guardmail:referral-reminder:${month}`, '1', 'NX');
    if (claimed !== 'OK') return;
    console.log(`[scheduler] Running monthly referral reminder for ${month}`);
    await sendReferralReminders();
  } catch (err) {
    console.error('[scheduler] referral reminder tick failed:', err);
  }
}

/** Start the scheduler. Safe to call once on boot. */
export function startScheduler(): void {
  if (timer) return;
  // Run an initial tick shortly after boot (offset so it doesn't collide
  // with other startup work), then on the interval.
  setTimeout(() => {
    runReminderTick().catch((e) => console.error('[scheduler] initial tick failed:', e));
  }, 30_000);
  timer = setInterval(() => {
    runReminderTick().catch((e) => console.error('[scheduler] tick failed:', e));
  }, TICK_INTERVAL_MS);
  // Don't keep the process alive just for the scheduler.
  if (typeof timer.unref === 'function') timer.unref();
  console.log(
    `[scheduler] Started (tick every ${TICK_INTERVAL_MS / 1000}s, reminder day ${REMINDER_DAY}, enabled=${REMINDER_ENABLED})`,
  );
}

/** Stop the scheduler (used in tests / shutdown). */
export function stopScheduler(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}