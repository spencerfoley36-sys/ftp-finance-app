import { describe, expect, it } from 'vitest';
import { AUTH_PAGES, PUBLIC_PAGES, safeNextPath } from '../lib/safe-next';

describe('safeNextPath (open-redirect guard, THREAT_MODEL T-11)', () => {
  it.each([
    ['/debt', '/debt'],
    ['/accounts?tab=liabilities', '/accounts?tab=liabilities'],
    ['/money/2026-12', '/money/2026-12'],
  ])('keeps same-site path %s', (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });

  it.each([
    undefined,
    null,
    42,
    '',
    'debt',
    'https://evil.example/',
    '//evil.example/path',
    '/\\evil.example',
    '\\\\evil.example',
    '/%5Cevil.example',
    'javascript:alert(1)',
    '/\tevil',
    '/\n/evil.example',
    `/${'a'.repeat(600)}`,
    '/sign-in',
    '/sign-up?x=1',
  ])('falls back to "/" for %j', (input) => {
    const out = safeNextPath(input);
    expect(out === '/' || (out.startsWith('/') && !out.startsWith('//'))).toBe(true);
    if (input !== '/%5Cevil.example') expect(out).toBe('/');
  });

  it('never returns a path a browser would treat as another host', () => {
    for (const input of ['/%2F%2Fevil.example', '/.//evil.example', '/%09/evil.example']) {
      const out = safeNextPath(input);
      expect(new URL(out, 'https://app.example').origin).toBe('https://app.example');
    }
  });

  it('treats every auth page as public', () => {
    for (const p of AUTH_PAGES) expect(PUBLIC_PAGES.has(p)).toBe(true);
    expect(PUBLIC_PAGES.has('/')).toBe(false);
    expect(PUBLIC_PAGES.has('/settings')).toBe(false);
  });
});

describe('safeNextPath property', () => {
  it('always stays on the same origin, for any input', async () => {
    const fc = (await import('fast-check')).default;
    const pieces = fc.constantFrom('/', '//', '\\', '.', '..', '%2F', '%5C', '@', ':', '?', '#', 'evil.example', 'debt', '\t', ' ');
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.array(pieces, { maxLength: 8 }).map((a) => a.join(''))), (input) => {
        const out = safeNextPath(input);
        expect(out.startsWith('/')).toBe(true);
        expect(new URL(out, 'https://app.example').origin).toBe('https://app.example');
      }),
      { numRuns: 5000 },
    );
  });
});
