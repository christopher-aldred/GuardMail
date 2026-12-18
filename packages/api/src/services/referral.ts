/**
 * Referral program helpers.
 *
 * The referral scheme ("Refer a friend, get 3 months of Hobby free"):
 *
 *   1. When a user verifies their registration email, we send them a
 *      second email containing their trackable sharing link
 *      (`${WEB_URL}/register?ref=<code>`).
 *   2. When another account signs up via that link AND verifies their
 *      email, the referrer earns 3 months (configurable) of the Hobby
 *      tier for free. Multiple successful referrals stack the reward.
 *
 * Anti-abuse: the scheme is limited to `MAX_ACCOUNTS_PER_IP` (default 3)
 * accounts per signup IP. A referral is only credited when:
 *   - the referrer exists and has a verified email, and
 *   - the referred account's signup IP has fewer than
 *     `MAX_ACCOUNTS_PER_IP` accounts registered from it.
 * Same-network referrals (two people in one household/office, or a
 * manual test from one machine) DO count — they are bounded by the
 * per-IP cap, which is the explicit anti-abuse measure.
 *
 * The reward is honoured at read time via `effectiveTierOf` (shared):
 * while `referral_hobby_until` is in the future AND the stored `tier` is
 * `free`, the account's effective tier is `hobby`. No background job is
 * needed to expire the reward, and a paid Stripe subscription always
 * takes precedence (paid `tier` ≠ `free`).
 */


/** Days of Hobby tier granted per successful referral. */
export const REFERRAL_HOBBY_DAYS = Number(process.env.REFERRAL_HOBBY_DAYS ?? 90);

/** Max accounts allowed per signup IP under the referral anti-abuse cap. */
export const MAX_ACCOUNTS_PER_IP = Number(process.env.MAX_ACCOUNTS_PER_IP ?? 3);

/** Public web base URL used to build shareable referral links. */
export const WEB_BASE_URL = process.env.WEB_URL ?? 'https://aiguard.email';

/** Alphabet for referral codes (no ambiguous chars: 0/O, 1/I/L omitted). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
const CODE_LENGTH = 8;

/**
 * Generate a fresh, random referral code. Uniqueness is enforced by a
 * unique DB index on `users.referral_code`; callers retry on conflict.
 */
export function generateReferralCode(): string {
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

/** Build the public, shareable referral link for a code. */
export function referralLink(code: string): string {
  return `${WEB_BASE_URL}/register?ref=${encodeURIComponent(code)}`;
}

/**
 * Resolve the client IP address from a Hono request, honouring the
 * `x-forwarded-for` / `x-real-ip` headers set by Railway / proxies.
 * Returns the first non-empty hop in X-Forwarded-For (left-most is the
 * originating client when the proxy chain is trusted), trimmed of any
 * surrounding whitespace. Falls back to '' when no IP can be determined.
 */
export function resolveSignupIp(c: {
  req: {
    header(name: string): string | undefined;
    raw: { socket?: { remoteAddress?: string } } & Request;
  };
}): string {
  const xff = c.req.header('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const real = c.req.header('x-real-ip');
  if (real) return real.trim();
  // Hono/node exposes the raw socket on the underlying request.
  const remote = (c.req.raw as unknown as { socket?: { remoteAddress?: string } }).socket?.remoteAddress;
  return remote ? remote.trim() : '';
}
/**
 * Send the monthly referral reminder to every verified, non-disabled
 * Free-tier user. Backfills a referral code for any legacy account that
 * lacks one so their link is usable. Best-effort per recipient; returns
 * aggregate counts. Used by the scheduler (1st of the month) and the
 * admin manual-trigger endpoint.
 */
export async function sendReferralReminders(): Promise<{
  total: number;
  sent: number;
  failed: number;
}> {
  const { userRepository } = await import('../db');
  const { sendReferralReminderEmail } = await import('./mail');
  const users = await userRepository.listVerifiedFreeUsers();
  let sent = 0;
  let failed = 0;
  for (const u of users) {
    try {
      // Backfill a referral code for legacy accounts so the link works.
      let code = u.referralCode;
      if (!code) {
        code = generateReferralCode();
        for (let attempt = 0; attempt < 4; attempt++) {
          if (!(await userRepository.findByReferralCode(code))) break;
          code = generateReferralCode();
        }
        await userRepository.setReferralCode(u.id, code);
      }
      const res = await sendReferralReminderEmail({
        to: u.email,
        username: u.username,
        referralLink: referralLink(code),
        rewardDays: REFERRAL_HOBBY_DAYS,
      });
      if (res.sent) sent++;
      else failed++;
    } catch (err) {
      console.error(`[referral] reminder failed for ${u.username}:`, err);
      failed++;
    }
  }
  console.log(`[referral] reminders: sent=${sent} failed=${failed} total=${users.length}`);
  return { total: users.length, sent, failed };
}
