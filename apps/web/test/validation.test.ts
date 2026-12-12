import { describe, expect, it } from 'vitest';
import { confirmSchema, fieldErrors, newPasswordSchema, signInSchema, signUpSchema } from '../lib/validation';

const GOOD = 'correct horse battery staple';

describe('auth input validation (server side)', () => {
  it('normalises email case and whitespace', () => {
    const r = signUpSchema.parse({ email: '  Pat@Example.COM ', password: GOOD });
    expect(r.email).toBe('pat@example.com');
  });

  it('rejects malformed and missing emails with a plain-language message', () => {
    for (const email of ['', 'pat', 'pat@', '@example.com', undefined]) {
      const r = signUpSchema.safeParse({ email, password: GOOD });
      expect(r.success).toBe(false);
      if (!r.success) expect(fieldErrors(r.error).email).toBeTruthy();
    }
  });

  it('requires at least 15 characters for a new password', () => {
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: 'x'.repeat(14) }).success).toBe(false);
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: 'x'.repeat(15) }).success).toBe(true);
  });

  it('caps new passwords at 72 bytes, counting multi-byte characters', () => {
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: 'x'.repeat(72) }).success).toBe(true);
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: 'x'.repeat(73) }).success).toBe(false);
    // 20 four-byte emoji = 80 bytes although only 20 code points.
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: '💰'.repeat(20) }).success).toBe(false);
  });

  it('has no composition rules', () => {
    expect(signUpSchema.safeParse({ email: 'a@b.co', password: 'all lowercase words here' }).success).toBe(true);
  });

  it('sign-in accepts any non-empty password (old accounts may predate rules)', () => {
    expect(signInSchema.safeParse({ email: 'a@b.co', password: 'short' }).success).toBe(true);
    expect(signInSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });

  it('new password must be typed the same twice', () => {
    const r = newPasswordSchema.safeParse({ password: GOOD, confirm: `${GOOD}!` });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).confirm).toMatch(/do not match/);
  });

  it('accepts only known link types and well-formed tokens', () => {
    expect(confirmSchema.safeParse({ token_hash: 'pkce_abcdef0123456789', type: 'email' }).success).toBe(true);
    expect(confirmSchema.safeParse({ token_hash: 'abcdef0123456789', type: 'recovery' }).success).toBe(true);
    expect(confirmSchema.safeParse({ token_hash: 'abcdef0123456789', type: 'invite' }).success).toBe(false);
    expect(confirmSchema.safeParse({ token_hash: 'abc"><script>', type: 'email' }).success).toBe(false);
  });
});
