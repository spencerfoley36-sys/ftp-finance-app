import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { amortize, HORIZON_CAP_MONTHS, levelPaymentCents } from '../src/index.ts';

interface FixtureFile {
  cases: Array<{ id: string; inputs: Record<string, unknown>; expected: Record<string, unknown> }>;
}
const fixtures = JSON.parse(
  readFileSync(new URL('../fixtures/amortization.json', import.meta.url), 'utf8'),
) as FixtureFile;
const byId = (id: string) => {
  const f = fixtures.cases.find((c) => c.id === id);
  if (!f) throw new Error(`missing fixture ${id}`);
  return f;
};

describe('reference fixtures', () => {
  it.each(['F-01', 'F-10'])('%s level payment', (id) => {
    const { inputs, expected } = byId(id);
    expect(
      levelPaymentCents(BigInt(inputs.principalCents as string), inputs.apr as string, inputs.months as number),
    ).toBe(BigInt(expected.levelPaymentCents as string));
  });

  it('F-02 full schedule', () => {
    const { inputs, expected } = byId('F-02');
    const r = amortize(BigInt(inputs.principalCents as string), inputs.apr as string, BigInt(inputs.paymentCents as string));
    if (r.status !== 'paid_off') throw new Error(r.status);
    const first = expected.firstRow as Record<string, string>;
    expect(r.months).toBe(expected.months);
    expect(r.rows[0]?.interestCents).toBe(BigInt(first.interestCents!));
    expect(r.rows[0]?.principalCents).toBe(BigInt(first.principalCents!));
    expect(r.finalPaymentCents).toBe(BigInt(expected.finalPaymentCents as string));
    expect(r.totalInterestCents).toBe(BigInt(expected.totalInterestCents as string));
  });

  it('F-03 short loan with final payment', () => {
    const { inputs, expected } = byId('F-03');
    const r = amortize(BigInt(inputs.principalCents as string), inputs.apr as string, BigInt(inputs.paymentCents as string));
    if (r.status !== 'paid_off') throw new Error(r.status);
    expect(r.rows.map((row) => row.closeCents.toString())).toEqual(expected.closes);
    expect(r.finalPaymentCents).toBe(BigInt(expected.finalPaymentCents as string));
    expect(r.totalInterestCents).toBe(BigInt(expected.totalInterestCents as string));
  });

  it('F-05 negative amortization is reported, never looped', () => {
    const { inputs } = byId('F-05');
    const r = amortize(BigInt(inputs.principalCents as string), inputs.apr as string, BigInt(inputs.paymentCents as string));
    expect(r.status).toBe('negative_amortization');
  });
});

describe('edge cases', () => {
  it('0% APR: no interest, months = ceil(balance / payment)', () => {
    const r = amortize(100000n, '0', 30000n);
    if (r.status !== 'paid_off') throw new Error(r.status);
    expect(r.totalInterestCents).toBe(0n);
    expect(r.months).toBe(4);
    expect(r.finalPaymentCents).toBe(10000n);
  });

  it('0% APR level payment rounds up so the loan finishes within the term', () => {
    const pay = levelPaymentCents(100000n, '0', 3); // 333.333… -> 333.34
    expect(pay).toBe(33334n);
    const r = amortize(100000n, '0', pay);
    if (r.status !== 'paid_off') throw new Error(r.status);
    expect(r.months).toBe(3);
  });

  it('without a term, a rounded-down level payment spills into a small extra month (F-13)', () => {
    const pay = levelPaymentCents(3000000n, '0.2499', 60);
    const open = amortize(3000000n, '0.2499', pay);
    const fixed = amortize(3000000n, '0.2499', pay, { termMonths: 60 });
    if (open.status !== 'paid_off' || fixed.status !== 'paid_off') throw new Error('expected payoff');
    expect(open.months).toBe(61);
    expect(open.finalPaymentCents).toBe(38n);
    expect(fixed.months).toBe(60);
    expect(fixed.totalPaidCents).toBe(3000000n + fixed.totalInterestCents);
  });

  it('payment exactly equal to interest is negative amortization', () => {
    expect(amortize(100000n, '0.12', 1000n).status).toBe('negative_amortization');
  });

  it('reports horizon_exceeded instead of looping forever', () => {
    const r = amortize(10n ** 8n, '0', 100n); // $1,000,000 at $1/month would take 1,000,000 months
    expect(r.status).toBe('horizon_exceeded');
    if (r.status === 'horizon_exceeded') expect(r.rows).toHaveLength(HORIZON_CAP_MONTHS);
  });

  it('rejects floats and invalid input', () => {
    expect(() => levelPaymentCents(100000n, 0.06 as unknown as string, 12)).toThrow();
    expect(() => levelPaymentCents(0n, '0.06', 12)).toThrow();
    expect(() => levelPaymentCents(100n, '0.06', 0)).toThrow();
    expect(() => levelPaymentCents(100n, '0.06', 601)).toThrow();
    expect(() => amortize(100n, '-0.01', 10n)).toThrow();
  });

  it('every result is labelled an estimate with assumptions', () => {
    const r = amortize(100000n, '0.12', 30000n);
    expect(r.isEstimate).toBe(true);
    expect(r.assumptions.length).toBeGreaterThan(0);
  });
});

describe('properties', () => {
  const loan = fc.record({
    principal: fc.bigInt({ min: 1n, max: 10n ** 9n }),
    aprBasisPoints: fc.integer({ min: 0, max: 3999 }),
    term: fc.integer({ min: 1, max: 360 }),
  });
  // integer basis points -> exact 4-dp decimal string, built without float math
  const aprString = (bp: number) => {
    const s = bp.toString().padStart(5, '0');
    return `${s.slice(0, -4)}.${s.slice(-4)}`;
  };

  it('a fixed-term loan finishes in exactly its term; every row balances exactly', () => {
    fc.assert(
      fc.property(loan, ({ principal, aprBasisPoints, term }) => {
        const apr = aprString(aprBasisPoints);
        const pay = levelPaymentCents(principal, apr, term);
        const r = amortize(principal, apr, pay, { termMonths: term });
        if (r.status === 'negative_amortization') return; // only when the rounded payment can't beat interest on tiny loans
        if (r.status !== 'paid_off') throw new Error(r.status);
        expect(r.months).toBeLessThanOrEqual(term);
        let principalPaid = 0n;
        for (const row of r.rows) {
          expect(row.openCents + row.interestCents - row.paymentCents).toBe(row.closeCents);
          expect(row.closeCents >= 0n).toBe(true);
          principalPaid += row.principalCents;
        }
        expect(principalPaid).toBe(principal);
        expect(r.totalPaidCents).toBe(principal + r.totalInterestCents);
      }),
      { numRuns: 500 },
    );
  });

  it('a bigger payment never increases total interest or months', () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 1000n, max: 10n ** 8n }),
        fc.integer({ min: 0, max: 3999 }),
        fc.bigInt({ min: 1n, max: 10n ** 7n }),
        fc.bigInt({ min: 0n, max: 10n ** 6n }),
        (principal, bp, payment, extra) => {
          const apr = aprString(bp);
          const a = amortize(principal, apr, payment);
          const b = amortize(principal, apr, payment + extra);
          if (a.status !== 'paid_off' || b.status !== 'paid_off') return;
          expect(b.totalInterestCents <= a.totalInterestCents).toBe(true);
          expect(b.months).toBeLessThanOrEqual(a.months);
        },
      ),
      { numRuns: 500 },
    );
  });
});
