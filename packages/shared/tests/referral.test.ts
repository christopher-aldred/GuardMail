import { effectiveTierOf } from '../src';

describe('effectiveTierOf (referral Hobby reward)', () => {
  it('returns the stored tier when there is no referral reward', () => {
    expect(effectiveTierOf({ tier: 'free' })).toBe('free');
    expect(effectiveTierOf({ tier: 'hobby' })).toBe('hobby');
    expect(effectiveTierOf({ tier: 'pro' })).toBe('pro');
    expect(effectiveTierOf({ tier: 'custom' })).toBe('custom');
  });

  it('returns hobby when the reward is active and the stored tier is free', () => {
    const future = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    expect(effectiveTierOf({ tier: 'free', referralHobbyUntil: future })).toBe('hobby');
    // ISO string form (serialised payloads) also works.
    expect(
      effectiveTierOf({ tier: 'free', referralHobbyUntil: future.toISOString() }),
    ).toBe('hobby');
  });

  it('falls back to free when the reward has expired', () => {
    const past = new Date(Date.now() - 1000);
    expect(effectiveTierOf({ tier: 'free', referralHobbyUntil: past })).toBe('free');
    expect(
      effectiveTierOf({ tier: 'free', referralHobbyUntil: past.toISOString() }),
    ).toBe('free');
  });

  it('does NOT downgrade a paid tier even while a reward is active', () => {
    const future = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    expect(effectiveTierOf({ tier: 'hobby', referralHobbyUntil: future })).toBe('hobby');
    expect(effectiveTierOf({ tier: 'pro', referralHobbyUntil: future })).toBe('pro');
  });

  it('treats an invalid reward timestamp as no reward', () => {
    expect(effectiveTierOf({ tier: 'free', referralHobbyUntil: 'not-a-date' })).toBe('free');
  });

  it('defaults to free for null/missing tier', () => {
    expect(effectiveTierOf({})).toBe('free');
    expect(effectiveTierOf({ tier: null })).toBe('free');
  });
});