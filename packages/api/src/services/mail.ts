/**
 * Transactional email sender (password reset, etc.) via the Resend API.
 *
 * Falls back to logging when SMTP_PASS is not configured so the flow
 * remains testable without a live email provider.
 */
import { deliverEmail } from './smtp-relay';

const FROM_ADDRESS = process.env.SMTP_FROM ?? 'help@aiguard.email';
const WEB_BASE_URL = process.env.WEB_URL ?? 'https://aiguard.email';

export interface PasswordResetMailInput {
  to: string;
  username: string;
  resetToken: string;
}

export async function sendPasswordResetEmail(
  input: PasswordResetMailInput,
): Promise<{ sent: boolean; error?: string }> {
  const resetUrl = `${WEB_BASE_URL}/reset-password?token=${input.resetToken}`;

  const text = [
    `Hi ${input.username},`,
    '',
    'You requested a password reset for your AI Guard Mail account.',
    'Click the link below to set a new password:',
    '',
    resetUrl,
    '',
    'This link expires in 1 hour.',
    'If you did not request this, you can safely ignore this email.',
    '',
    '— AI Guard Mail',
  ].join('\n');

  const html = [
    `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">`,
    `<h2 style="color:#1e293b">AI Guard Mail — Password Reset</h2>`,
    `<p>Hi <strong>${input.username}</strong>,</p>`,
    `<p>You requested a password reset for your AI Guard Mail account.`,
    `Click the button below to set a new password:</p>`,
    `<p style="margin:24px 0">`,
    `<a href="${resetUrl}" style="background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;display:inline-block">Reset Password</a>`,
    `</p>`,
    `<p style="color:#64748b;font-size:14px">Or copy this link: ${resetUrl}</p>`,
    `<p style="color:#64748b;font-size:14px">This link expires in 1 hour.</p>`,
    `<p style="color:#64748b;font-size:14px">If you did not request this, you can safely ignore this email.</p>`,
    `<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">`,
    `<p style="color:#94a3b8;font-size:12px">AI Guard Mail — Secure AI agent email</p>`,
    `</div>`,
  ].join('');

  const result = await deliverEmail({
    from: FROM_ADDRESS,
    to: input.to,
    subject: 'AI Guard Mail — Reset your password',
    text,
    html,
  });

  if (!result.delivered) {
    console.warn('[mail] Password reset email not delivered:', result.error);
  }
  return { sent: result.delivered, error: result.error };
}

export interface VerificationMailInput {
  to: string;
  username: string;
  verifyToken: string;
}

export async function sendVerificationEmail(
  input: VerificationMailInput,
): Promise<{ sent: boolean; error?: string }> {
  const verifyUrl = `${WEB_BASE_URL}/verify-email?token=${input.verifyToken}`;

  const text = [
    `Hi ${input.username},`,
    '',
    'Welcome to AI Guard Mail! Please verify your email address to unlock',
    'higher sending limits (100 emails/day). Unverified accounts are capped',
    'at 100 sent emails in total.',
    '',
    'Click the link below to verify your email:',
    '',
    verifyUrl,
    '',
    'If you did not create an account, you can safely ignore this email.',
    '',
    '— AI Guard Mail',
  ].join('\n');

  const html = [
    `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">`,
    `<h2 style="color:#1e293b">AI Guard Mail — Verify your email</h2>`,
    `<p>Hi <strong>${input.username}</strong>,</p>`,
    `<p>Welcome to AI Guard Mail! Verify your email address to unlock higher`,
    `sending limits (100 emails/day). Unverified accounts are capped at 100`,
    `sent emails in total.</p>`,
    `<p style="margin:24px 0">`,
    `<a href="${verifyUrl}" style="background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;display:inline-block">Verify Email</a>`,
    `</p>`,
    `<p style="color:#64748b;font-size:14px">Or copy this link: ${verifyUrl}</p>`,
    `<p style="color:#64748b;font-size:14px">If you did not create an account, you can safely ignore this email.</p>`,
    `<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">`,
    `<p style="color:#94a3b8;font-size:12px">AI Guard Mail — Secure AI agent email</p>`,
    `</div>`,
  ].join('');

  const result = await deliverEmail({
    from: FROM_ADDRESS,
    to: input.to,
    subject: 'AI Guard Mail — Verify your email',
    text,
    html,
  });

  if (!result.delivered) {
    console.warn('[mail] Verification email not delivered:', result.error);
  }
  return { sent: result.delivered, error: result.error };
}

export interface ReferralShareMailInput {
  to: string;
  username: string;
  referralCode: string;
  referralLink: string;
  rewardDays: number;
  maxAccountsPerIp: number;
}

/**
 * Second email sent after a user verifies their address: contains their
 * trackable sharing link and the rules of the referral scheme. Best-effort
 * delivery — flow continues on failure.
 */
export async function sendReferralShareEmail(
  input: ReferralShareMailInput,
): Promise<{ sent: boolean; error?: string }> {
  const months = Math.round(input.rewardDays / 30);
  const text = [
    `Hi ${input.username},`,
    '',
    'Your email is verified — welcome aboard!',
    '',
    `Want ${months} months of the Hobby plan for free? Share your personal link:`,
    '',
    input.referralLink,
    '',
    `When someone signs up with that link and verifies their email, you earn ${input.rewardDays} days of Hobby (custom domain, no branding footer, higher limits). Each successful referral stacks more time.`,
    '',
    'Happy sharing,',
    '— AI Guard Mail',
  ].join('\n');

  const html = [
    '<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">',
    '<h2 style="color:#1e293b">AI Guard Mail — Refer a friend, get Hobby free</h2>',
    `<p>Hi <strong>${input.username}</strong>,</p>`,
    '<p>Your email is verified — welcome aboard!</p>',
    `<p>Want ${months} months of the Hobby plan for free? Share your personal referral link:</p>`,
    '<p style="margin:24px 0">',
    `<a href="${input.referralLink}" style="background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;display:inline-block">Share AI Guard Mail</a>`,
    '</p>',
    `<p style="color:#64748b;font-size:14px">Or copy this link: ${input.referralLink}</p>`,
    `<p style="color:#64748b;font-size:14px">When someone signs up with that link and verifies their email, you earn ${input.rewardDays} days of Hobby (custom domain, no branding footer, higher limits). Each successful referral stacks more time.</p>`,
    '<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">',
    '<p style="color:#94a3b8;font-size:12px">AI Guard Mail — Secure AI agent email</p>',
    '</div>',
  ].join('');

  const result = await deliverEmail({
    from: FROM_ADDRESS,
    to: input.to,
    subject: 'AI Guard Mail — Get 3 months of Hobby free',
    text,
    html,
  });

  if (!result.delivered) {
    console.warn('[mail] Referral share email not delivered:', result.error);
  }
  return { sent: result.delivered, error: result.error };
}

export interface ReferralRewardMailInput {
  to: string;
  username: string;
  referredUsername: string;
  rewardDays: number;
  referralHobbyUntil: Date;
}

export interface ReferralUsedMailInput {
  to: string;
  username: string;
  referredUsername: string;
  rewardDays: number;
}

/**
 * Sent to a referrer the moment someone signs up with their link —
 * before the referred account has verified. Lets the referrer know their
 * link is working and that the reward lands once the new account verifies.
 * Best-effort delivery.
 */
export async function sendReferralUsedEmail(
  input: ReferralUsedMailInput,
): Promise<{ sent: boolean; error?: string }> {
  const months = Math.max(1, Math.round(input.rewardDays / 30));
  const text = [
    `Hi ${input.username},`,
    '',
    `Good news — someone just signed up for AI Guard Mail using your referral link!`,
    '',
    `Once ${input.referredUsername} verifies their email address, you'll earn ${input.rewardDays} days (${months} months) of the Hobby plan for free — stacked on top of any reward you already have.`,
    '',
    `We'll email you again the moment your reward is active.`,
    '',
    '— AI Guard Mail',
  ].join('\n');

  const html = [
    '<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">',
    '<h2 style="color:#1e293b">AI Guard Mail — Your referral link was used!</h2>',
    `<p>Hi <strong>${input.username}</strong>,</p>`,
    `<p>Good news — someone just signed up for AI Guard Mail using your referral link!</p>`,
    `<p style="color:#64748b;font-size:14px">Once <strong>${input.referredUsername}</strong> verifies their email address, you'll earn ${input.rewardDays} days (${months} months) of the Hobby plan for free — stacked on top of any reward you already have.</p>`,
    `<p style="color:#64748b;font-size:14px">We'll email you again the moment your reward is active.</p>`,
    '<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">',
    '<p style="color:#94a3b8;font-size:12px">AI Guard Mail — Secure AI agent email</p>',
    '</div>',
  ].join('');

  const result = await deliverEmail({
    from: FROM_ADDRESS,
    to: input.to,
    subject: 'AI Guard Mail — Your referral link was used!',
    text,
    html,
  });

  if (!result.delivered) {
    console.warn('[mail] Referral used email not delivered:', result.error);
  }
  return { sent: result.delivered, error: result.error };
}

/**
 * Sent to a referrer when a referred account verifies their email and
 * the reward is granted/extended. Best-effort delivery.
 */
export async function sendReferralRewardEmail(
  input: ReferralRewardMailInput,
): Promise<{ sent: boolean; error?: string }> {
  const untilStr = input.referralHobbyUntil.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const months = Math.max(1, Math.round(input.rewardDays / 30));

  const text = [
    `Hi ${input.username},`,
    '',
    `Great news — ${input.referredUsername} just verified their email!`,
    '',
    `You've earned ${input.rewardDays} more days (${months} months) of the Hobby plan for free. Your Hobby reward is now active until ${untilStr}.`,
    '',
    `Keep sharing your link to stack more free Hobby time.`,
    '',
    '— AI Guard Mail',
  ].join('\n');

  const html = [
    '<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">',
    '<h2 style="color:#1e293b">AI Guard Mail — You earned Hobby free!</h2>',
    `<p>Hi <strong>${input.username}</strong>,</p>`,
    `<p>Great news — <strong>${input.referredUsername}</strong> just verified their email!</p>`,
    `<p style="color:#64748b;font-size:14px">You've earned <strong>${input.rewardDays} more days</strong> (${months} months) of the Hobby plan for free. Your Hobby reward is now active until <strong>${untilStr}</strong>.</p>`,
    `<p style="color:#64748b;font-size:14px">Keep sharing your link to stack more free Hobby time.</p>`,
    '<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">',
    '<p style="color:#94a3b8;font-size:12px">AI Guard Mail — Secure AI agent email</p>',
    '</div>',
  ].join('');

  const result = await deliverEmail({
    from: FROM_ADDRESS,
    to: input.to,
    subject: `AI Guard Mail — You earned ${months} months of Hobby free!`,
    text,
    html,
  });

  if (!result.delivered) {
    console.warn('[mail] Referral reward email not delivered:', result.error);
  }
  return { sent: result.delivered, error: result.error };
}

export interface ReferralReminderMailInput {
  to: string;
  username: string;
  referralLink: string;
  rewardDays: number;
}

/**
 * Monthly nudge sent to verified Free-tier users reminding them they can
 * earn the Hobby plan for free via the referral scheme. Best-effort
 * delivery. Triggered automatically on the 1st of each month (UTC) by the
 * scheduler, or manually by an admin via POST /api/admin/referral-reminder.
 */
export async function sendReferralReminderEmail(
  input: ReferralReminderMailInput,
): Promise<{ sent: boolean; error?: string }> {
  const months = Math.max(1, Math.round(input.rewardDays / 30));
  const text = [
    `Hi ${input.username},`,
    '',
    'A quick reminder: you can get the Hobby plan for free by sharing AI Guard Mail.',
    '',
    `For every friend who signs up with your link and verifies their email, you earn ${input.rewardDays} days (${months} months) of Hobby — custom domain, no branding footer, and higher sending limits. Referrals stack, so the more you share, the more free Hobby you earn.`,
    '',
    'Your personal referral link:',
    input.referralLink,
    '',
    '— AI Guard Mail',
  ].join('\n');

  const html = [
    '<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px">',
    '<h2 style="color:#1e293b">AI Guard Mail — Get Hobby for free</h2>',
    `<p>Hi <strong>${input.username}</strong>,</p>`,
    '<p>A quick reminder: you can get the Hobby plan for free by sharing AI Guard Mail.</p>',
    `<p style="color:#64748b;font-size:14px">For every friend who signs up with your link and verifies their email, you earn ${input.rewardDays} days (${months} months) of Hobby — custom domain, no branding footer, and higher sending limits. Referrals stack, so the more you share, the more free Hobby you earn.</p>`,
    '<p style="margin:24px 0">',
    `<a href="${input.referralLink}" style="background:#2563eb;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;display:inline-block">Share AI Guard Mail</a>`,
    '</p>',
    `<p style="color:#64748b;font-size:14px">Or copy this link: ${input.referralLink}</p>`,
    '<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0">',
    '<p style="color:#94a3b8;font-size:12px">AI Guard Mail — Secure AI agent email</p>',
    '</div>',
  ].join('');

  const result = await deliverEmail({
    from: FROM_ADDRESS,
    to: input.to,
    subject: 'AI Guard Mail — Get the Hobby plan for free',
    text,
    html,
  });

  if (!result.delivered) {
    console.warn('[mail] Referral reminder email not delivered:', result.error);
  }
  return { sent: result.delivered, error: result.error };
}
