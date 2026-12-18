/**
 * Tests for the scheduler's tick guard logic.
 *
 * Mocks Redis and the reminder sender so the only logic under test is
 * "should this tick fire the reminder?" — i.e. the day-of-month and
 * once-per-month idempotency guards.
 */
import { runReminderTick } from '../src/services/scheduler';

const REDIS_GET = jest.fn();
const REDIS_SET = jest.fn();
const sendReferralReminders = jest.fn(async () => ({ total: 0, sent: 0, failed: 0 }));

jest.mock('ioredis', () => jest.fn(() => ({
    on: jest.fn(),
    get: (...a: unknown[]) => REDIS_GET(...a),
    set: (...a: unknown[]) => REDIS_SET(...a),
})));

jest.mock('../src/services/referral', () => ({
  sendReferralReminders: (...a: unknown[]) => sendReferralReminders(...a),
}));

// Control `new Date()` inside the scheduler by pinning the global Date.
let pinned: Date;
let RealDate: DateConstructor;

function pinDate(d: Date) {
  pinned = d;
  const R = RealDate as unknown as { new (...a: unknown[]): Date };
  (global as unknown as { Date: DateConstructor }).Date = class extends R {
    constructor(...a: unknown[]) {
      if (a.length === 0) return pinned as unknown as Date;
      return new (RealDate as unknown as (...a: unknown[]) => Date)(...a) as Date;
    }
    static now() { return pinned.getTime(); }
  } as unknown as DateConstructor;
}

describe('scheduler referral-reminder guards', () => {
  beforeAll(() => {
    RealDate = global.Date;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    REDIS_GET.mockResolvedValue(null);
    REDIS_SET.mockResolvedValue('OK');
    sendReferralReminders.mockResolvedValue({ total: 0, sent: 0, failed: 0 });
  });
  afterAll(() => {
    (global as unknown as { Date: DateConstructor }).Date = RealDate;
  });

  it('does NOT fire on a day other than the 1st', async () => {
    pinDate(new Date(Date.UTC(2026, 6, 15, 9, 0, 0))); // 15th July
    await runReminderTick();
    expect(sendReferralReminders).not.toHaveBeenCalled();
    expect(REDIS_SET).not.toHaveBeenCalled();
  });

  it('fires once on the 1st when the marker is a previous month', async () => {
    pinDate(new Date(Date.UTC(2026, 6, 1, 9, 0, 0))); // 1st July
    REDIS_GET.mockResolvedValue('2026-06'); // last ran in June
    await runReminderTick();
    expect(REDIS_SET).toHaveBeenCalledWith('guardmail:referral-reminder:2026-07', '1', 'NX');
    expect(sendReferralReminders).toHaveBeenCalledTimes(1);
  });

  it('does NOT fire again on the 1st when already marked for this month', async () => {
    pinDate(new Date(Date.UTC(2026, 6, 1, 9, 0, 0))); // 1st July
    REDIS_GET.mockResolvedValue('2026-07'); // already ran this month
    await runReminderTick();
    expect(REDIS_SET).not.toHaveBeenCalled();
    expect(sendReferralReminders).not.toHaveBeenCalled();
  });

  it('fires on the 1st when no marker exists yet', async () => {
    pinDate(new Date(Date.UTC(2026, 6, 1, 9, 0, 0))); // 1st July
    REDIS_GET.mockResolvedValue(null);
    await runReminderTick();
    expect(REDIS_SET).toHaveBeenCalledWith('guardmail:referral-reminder:2026-07', '1', 'NX');
    expect(sendReferralReminders).toHaveBeenCalledTimes(1);
  });
});