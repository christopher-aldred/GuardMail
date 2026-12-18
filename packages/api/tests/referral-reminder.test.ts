/**
 * Tests for the referral reminder sender and scheduler guards.
 *
 * The sender and scheduler both touch the DB / Redis, so these tests
 * mock the repositories and the mail + redis modules to exercise the
 * orchestration logic in isolation (no live DB / Redis required).
 */
import { sendReferralReminders, generateReferralCode, referralLink, REFERRAL_HOBBY_DAYS } from '../src/services/referral';

// Mock the lazy-imported db + mail modules the sender uses.
const mockUsers = [
  { id: 'u1', username: 'alice', email: 'alice@example.com', referralCode: 'ALICECODE' },
  { id: 'u2', username: 'bob', email: 'bob@example.com', referralCode: null }, // legacy, needs backfill
  { id: 'u3', username: 'carol', email: 'carol@example.com', referralCode: 'CAROLCODE' },
];

const mockUserRepository = {
  listVerifiedFreeUsers: jest.fn(async () => mockUsers),
  findByReferralCode: jest.fn(async () => null), // no collisions
  setReferralCode: jest.fn(async () => ({})),
};

jest.mock('../src/db', () => ({
  // The sender does `await import('../db')` — hand back our mock.
  userRepository: mockUserRepository,
}));

const sendReferralReminderEmail = jest.fn(async () => ({ sent: true }));
jest.mock('../src/services/mail', () => ({
  sendReferralReminderEmail,
}));

describe('sendReferralReminders', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sendReferralReminderEmail.mockResolvedValue({ sent: true });
  });

  it('sends a reminder to every verified free user and returns counts', async () => {
    const res = await sendReferralReminders();
    expect(res.total).toBe(3);
    expect(res.sent).toBe(3);
    expect(res.failed).toBe(0);
    expect(sendReferralReminderEmail).toHaveBeenCalledTimes(3);
  });

  it('backfills a referral code for legacy users without one', async () => {
    await sendReferralReminders();
    // bob (id u2) had no code; setReferralCode should have been called.
    expect(mockUserRepository.setReferralCode).toHaveBeenCalledWith('u2', expect.any(String));
    // alice/carol already had codes, so setReferralCode called exactly once.
    expect(mockUserRepository.setReferralCode).toHaveBeenCalledTimes(1);
  });

  it('counts a delivery failure as failed but continues', async () => {
    sendReferralReminderEmail
      .mockResolvedValueOnce({ sent: true })
      .mockResolvedValueOnce({ sent: false, error: 'bounced' })
      .mockResolvedValueOnce({ sent: true });
    const res = await sendReferralReminders();
    expect(res.sent).toBe(2);
    expect(res.failed).toBe(1);
    expect(res.total).toBe(3);
  });

  it('counts an exception as failed but continues', async () => {
    sendReferralReminderEmail
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ sent: true })
      .mockResolvedValueOnce({ sent: true });
    const res = await sendReferralReminders();
    expect(res.failed).toBe(1);
    expect(res.sent).toBe(2);
  });

  it('builds the referral link from the code in the email payload', async () => {
    await sendReferralReminders();
    const call = sendReferralReminderEmail.mock.calls.find(
      (c) => c[0].username === 'alice',
    );
    expect(call?.[0].referralLink).toBe(referralLink('ALICECODE'));
    expect(call?.[0].rewardDays).toBe(REFERRAL_HOBBY_DAYS);
  });
});

describe('referral reminder helpers', () => {
  it('generateReferralCode stays within the unambiguous alphabet', () => {
    const code = generateReferralCode();
    expect(code).toHaveLength(8);
    expect(code).not.toMatch(/[01OIL]/);
  });
});