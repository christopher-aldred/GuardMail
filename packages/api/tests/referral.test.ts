/**
 * Tests for the referral program: code generation, link building, the
 * signup-IP resolver, and register-schema validation of the `ref` field.
 *
 * These exercise pure helpers + schema validation that run before any DB
 * query, so no live DB is required (mirrors the auth-routes.test.ts suite).
 */
import { generateReferralCode, referralLink, resolveSignupIp, REFERRAL_HOBBY_DAYS, MAX_ACCOUNTS_PER_IP } from '../src/services/referral';
import { registerSchema } from '../src/auth/schemas';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

describe('referral code generation', () => {
  it('produces an 8-char code from the unambiguous alphabet', () => {
    const code = generateReferralCode();
    expect(code).toHaveLength(8);
    for (const ch of code) {
      expect(CODE_ALPHABET).toContain(ch);
    }
  });

  it('does not include ambiguous characters (0/O/1/I/L)', () => {
    for (let i = 0; i < 50; i++) {
      const code = generateReferralCode();
      expect(code).not.toMatch(/[01OIL]/);
    }
  });

  it('generates a high-entropy variety of codes', () => {
    const codes = new Set<string>();
    for (let i = 0; i < 1000; i++) codes.add(generateReferralCode());
    // 1000 draws of 32^8 space should be almost all unique.
    expect(codes.size).toBeGreaterThan(990);
  });
});

describe('referralLink', () => {
  it('builds a shareable link ending with the encoded code', () => {
    expect(referralLink('ABCD1234')).toMatch(/\/register\?ref=ABCD1234$/);
  });

  it('URL-encodes the code', () => {
    // Even though our alphabet is URL-safe, the encoder must not break.
    expect(referralLink('A+B/C')).toMatch(/\/register\?ref=A%2BB%2FC$/);
  });
});

describe('resolveSignupIp', () => {
  it('takes the first hop of x-forwarded-for', () => {
    const c = {
      req: {
        header: (name: string) =>
          name === 'x-forwarded-for' ? '203.0.113.5, 10.0.0.1' : undefined,
        raw: {} as Request,
      },
    };
    expect(resolveSignupIp(c)).toBe('203.0.113.5');
  });

  it('falls back to x-real-ip when x-forwarded-for is absent', () => {
    const c = {
      req: {
        header: (name: string) =>
          name === 'x-real-ip' ? '198.51.100.7' : undefined,
        raw: {} as Request,
      },
    };
    expect(resolveSignupIp(c)).toBe('198.51.100.7');
  });

  it('returns "" when no IP headers or socket are present', () => {
    const c = {
      req: { header: () => undefined, raw: {} as Request },
    };
    expect(resolveSignupIp(c)).toBe('');
  });
});

describe('referral config defaults', () => {
  it('exposes a sane default reward window and per-IP cap', () => {
    expect(REFERRAL_HOBBY_DAYS).toBeGreaterThan(0);
    expect(MAX_ACCOUNTS_PER_IP).toBeGreaterThan(0);
  });
});

describe('registerSchema (referral `ref` field)', () => {
  const base = { username: 'alice', email: 'a@b.com', password: 'password123' };

  it('accepts a registration without a ref', () => {
    expect(registerSchema.safeParse(base).success).toBe(true);
  });

  it('accepts a registration with a referral code', () => {
    expect(registerSchema.safeParse({ ...base, ref: 'ABCD1234' }).success).toBe(true);
  });

  it('rejects an over-long referral code (>32 chars)', () => {
    const res = registerSchema.safeParse({ ...base, ref: 'X'.repeat(33) });
    expect(res.success).toBe(false);
  });

  it('rejects an empty-string ref', () => {
    const res = registerSchema.safeParse({ ...base, ref: '' });
    expect(res.success).toBe(false);
  });
});