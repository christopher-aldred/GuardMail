/**
 * Referral program routes (authenticated).
 *
 *   GET /api/referral — the current user's referral code, shareable link,
 *   referral counts, and Hobby reward status.
 *
 * The actual referral award is granted in the verify-email handler; this
 * route is read-only display/status for the web UI.
 */
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ApiResponse, ReferralInfo } from '@guardmail/shared';
import type { AuthEnv } from '../middleware/auth';
import { userRepository } from '../db';
import {
  generateReferralCode,
  referralLink,
  REFERRAL_HOBBY_DAYS,
  MAX_ACCOUNTS_PER_IP,
} from '../services/referral';

export const referralRoutes = new Hono<AuthEnv>();

// GET /api/referral
referralRoutes.get('/', async (c) => {
  const auth = c.get('auth');
  let user = await userRepository.findById(auth.user.id);
  if (!user) throw new HTTPException(404, { message: 'User not found' });

  // Backfill a referral code for accounts created before the scheme
  // existed. Idempotent — once set, we never regenerate it. Retry on the
  // unlikely unique-index collision.
  if (!user.referralCode) {
    let code = generateReferralCode();
    for (let attempt = 0; attempt < 4; attempt++) {
      if (!(await userRepository.findByReferralCode(code))) break;
      code = generateReferralCode();
    }
    const updated = await userRepository.setReferralCode(user.id, code);
    if (updated) user = updated;
  }

  const code = user.referralCode;
  const [referralsTotal, referralsVerified] = await Promise.all([
    userRepository.countReferralsBy(user.id),
    userRepository.countVerifiedReferralsBy(user.id),
  ]);

  const until = user.referralHobbyUntil;
  const active = !!until && new Date(until).getTime() > Date.now();

  const data: ReferralInfo = {
    referralCode: code,
    referralLink: code ? referralLink(code) : '',
    referralsTotal,
    referralsVerified,
    referralHobbyUntil: until ? new Date(until).toISOString() : null,
    referralHobbyActive: active,
    rewardDays: REFERRAL_HOBBY_DAYS,
    maxAccountsPerIp: MAX_ACCOUNTS_PER_IP,
  };
  const body: ApiResponse<ReferralInfo> = { success: true, data };
  return c.json(body);
});