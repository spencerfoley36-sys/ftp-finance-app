import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { addMonths, amortize, planPayoff, type DebtInput, type PayoffResult, type Strategy } from '../src/index.ts';

const fixture = JSON.parse(readFileSync(new URL('../fixtures/debt-payoff.json', import.meta.url), 'utf8')).cases[0];
const f04Debts: DebtInput[] = fixture.inputs.debts.map((d: Record<string, string>) => ({
  id: d.id,
  principalCents: BigInt(d.principalCents!),
  apr: d.apr,
  minPaymentCents: BigInt(d.minPaymentCents!),
}));

function paidOff(r: PayoffResult) {
  if (r.status !== 'paid_off') throw new Error(`expected paid_off, got ${r.status}`);
  return r;
}

describe('F-04 snowball vs avalanche (first 3 months)', () => {
  it.each(['snowball', 'avalanche'] as const)('%s', (strategy) => {
    const exp = fixture.expected[strategy];
    const r = paidOff(
      planPayoff({ debts: f04Debts, strategy, extraMonthlyCents: BigInt(fixture.inputs.extraMonthlyCents), startMonth: '2027-01' }),
    );
    expect(r.order).toEqual(exp.order);
    for (const id of ['A', 'B']) {
      const closes = r.schedule.slice(0, 3).map((m) => m.debts.find((d) => d.id === id)!.closeCents.toString());
      expect(closes).toEqual(exp.closes[id]);
    }
    const interest3 = r.schedule.slice(0, 3).flatMap((m) => m.debts).reduce((a, d) => a + d.interestCents, 0n);
    expect(interest3.toString()).toBe(exp.interest3MonthsCents);
    expect(r.schedule[0]!.month).toBe('2027-01');
    expect(r.isEstimate).toBe(true);
  });

  it('avalanche costs less interest than snowball over the full plan here', () => {
    const run = (strategy: Strategy) =>
      paidOff(planPayoff({ debts: f04Debts, strategy, extraMonthlyCents: 18000n, startMonth: '2027-01' }));
    expect(run('avalanche').totalInterestCents < run('snowball').totalInterestCents).toBe(true);
    expect(run('avalanche').baselineComparison!.interestSavedCents > 0n).toBe(true);
  });
});

describe('single debt and baselines', () => {
  it('one debt with no extra matches the single-loan schedule (F-03)', () => {
    const r = paidOff(
      planPayoff({
        debts: [{ id: 'X', principalCents: 100000n, apr: '0.12', minPaymentCents: 30000n }],
        strategy: 'avalanche',
        extraMonthlyCents: 0n,
        startMonth: '2027-11',
      }),
    );
    const single = amortize(100000n, '0.12', 30000n);
    if (single.status !== 'paid_off') throw new Error();
    expect(r.months).toBe(4);
    expect(r.totalInterestCents).toBe(single.totalInterestCents);
    expect(r.debtFreeMonth).toBe('2028-02');
    expect(r.baselineComparison).toEqual({ interestSavedCents: 0n, monthsSaved: 0 });
  });

  it('minimum-only has no baseline comparison and no rollover', () => {
    const r = paidOff(planPayoff({ debts: f04Debts, strategy: 'minimum_only', extraMonthlyCents: 0n, startMonth: '2027-01' }));
    expect(r.baselineComparison).toBeNull();
    for (const m of r.schedule) for (const d of m.debts) {
      const min = d.id === 'A' ? 3000n : 9000n;
      expect(d.paymentCents <= min).toBe(true);
    }
  });

  it('freed minimums roll to the next debt in the same month (cascade)', () => {
    const r = paidOff(
      planPayoff({
        debts: [
          { id: 'small', principalCents: 5000n, apr: '0', minPaymentCents: 2500n },
          { id: 'big', principalCents: 100000n, apr: '0', minPaymentCents: 2500n },
        ],
        strategy: 'snowball',
        extraMonthlyCents: 1000n,
        startMonth: '2027-01',
      }),
    );
    // Month 2: small needs 1,500 of the 6,000 pool; big receives the other 4,500.
    const m2 = r.schedule[1]!.debts;
    expect(m2.find((d) => d.id === 'small')!.paymentCents).toBe(1500n);
    expect(m2.find((d) => d.id === 'big')!.paymentCents).toBe(4500n);
  });
});

describe('order and tie-breaks', () => {
  const tie: DebtInput[] = [
    { id: 'c', principalCents: 1000n, apr: '0.20', minPaymentCents: 100n },
    { id: 'b', principalCents: 1000n, apr: '0.20', minPaymentCents: 100n },
    { id: 'a', principalCents: 1000n, apr: '0.10', minPaymentCents: 100n },
  ];
  it('snowball: equal balances -> higher APR first, then id', () => {
    expect(paidOff(planPayoff({ debts: tie, strategy: 'snowball', extraMonthlyCents: 0n, startMonth: '2027-01' })).order).toEqual(['b', 'c', 'a']);
  });
  it('avalanche: equal APR -> lower balance first, then id', () => {
    expect(paidOff(planPayoff({ debts: tie, strategy: 'avalanche', extraMonthlyCents: 0n, startMonth: '2027-01' })).order).toEqual(['b', 'c', 'a']);
  });
  it('custom: uses the given order and rejects incomplete ones', () => {
    expect(
      paidOff(planPayoff({ debts: tie, strategy: 'custom', customOrder: ['a', 'c', 'b'], extraMonthlyCents: 0n, startMonth: '2027-01' })).order,
    ).toEqual(['a', 'c', 'b']);
    expect(() => planPayoff({ debts: tie, strategy: 'custom', customOrder: ['a', 'c'], extraMonthlyCents: 0n, startMonth: '2027-01' })).toThrow();
    expect(() => planPayoff({ debts: tie, strategy: 'custom', customOrder: ['a', 'a', 'b'], extraMonthlyCents: 0n, startMonth: '2027-01' })).toThrow();
  });
});

describe('failure states (never loop, never an infinite date)', () => {
  it('missing APR or minimum', () => {
    const r = planPayoff({
      debts: [{ id: 'x', principalCents: 1000n, apr: null, minPaymentCents: null }],
      strategy: 'snowball',
      extraMonthlyCents: 0n,
      startMonth: '2027-01',
    });
    expect(r.status).toBe('missing_inputs');
    if (r.status === 'missing_inputs') expect(r.missing[0]!.fields).toEqual(['apr', 'minPayment']);
  });

  it('F-05 minimum-only where the minimum does not cover interest', () => {
    const r = planPayoff({
      debts: [{ id: 'x', principalCents: 500000n, apr: '0.24', minPaymentCents: 9000n }],
      strategy: 'minimum_only',
      extraMonthlyCents: 0n,
      startMonth: '2027-01',
    });
    expect(r).toMatchObject({ status: 'negative_amortization', debtIds: ['x'] });
  });

  it('a strategy whose whole pool cannot cover interest', () => {
    const r = planPayoff({
      debts: [{ id: 'x', principalCents: 500000n, apr: '0.24', minPaymentCents: 9000n }],
      strategy: 'avalanche',
      extraMonthlyCents: 1000n,
      startMonth: '2027-01',
    });
    expect(r.status).toBe('negative_amortization');
  });

  it('warns when a lower-priority debt grows before it becomes the focus, but still plans', () => {
    const r = paidOff(
      planPayoff({
        debts: [
          { id: 'small', principalCents: 50000n, apr: '0.05', minPaymentCents: 2500n },
          { id: 'big', principalCents: 500000n, apr: '0.24', minPaymentCents: 9000n },
        ],
        strategy: 'snowball',
        extraMonthlyCents: 20000n,
        startMonth: '2027-01',
      }),
    );
    expect(r.warnings).toEqual([{ id: 'big', code: 'grows_before_focus' }]);
    // Under avalanche the same debt is the focus, so there is nothing to warn about.
    const av = paidOff(
      planPayoff({
        debts: [
          { id: 'small', principalCents: 50000n, apr: '0.05', minPaymentCents: 2500n },
          { id: 'big', principalCents: 500000n, apr: '0.24', minPaymentCents: 9000n },
        ],
        strategy: 'avalanche',
        extraMonthlyCents: 20000n,
        startMonth: '2027-01',
      }),
    );
    expect(av.warnings).toEqual([]);
  });

  it('horizon exceeded', () => {
    const r = planPayoff({
      debts: [{ id: 'x', principalCents: 10n ** 8n, apr: '0', minPaymentCents: 100n }],
      strategy: 'snowball',
      extraMonthlyCents: 0n,
      startMonth: '2027-01',
    });
    expect(r.status).toBe('horizon_exceeded');
  });

  it('rejects invalid input', () => {
    const base = { strategy: 'snowball' as const, extraMonthlyCents: 0n, startMonth: '2027-01' };
    expect(() => planPayoff({ ...base, debts: [] })).toThrow();
    expect(() => planPayoff({ ...base, debts: [{ id: 'x', principalCents: 0n, apr: '0.1', minPaymentCents: 1n }] })).toThrow();
    expect(() => planPayoff({ ...base, extraMonthlyCents: -1n, debts: f04Debts })).toThrow();
    expect(() => planPayoff({ ...base, startMonth: '2027-13', debts: f04Debts })).toThrow();
    expect(() => planPayoff({ ...base, debts: [f04Debts[0]!, f04Debts[0]!] })).toThrow();
  });
});

describe('addMonths', () => {
  it.each([
    ['2027-01', 0, '2027-01'],
    ['2027-11', 2, '2028-01'],
    ['2027-12', 1, '2028-01'],
    ['2027-01', 599, '2076-12'],
  ])('%s + %i = %s', (m, k, expected) => expect(addMonths(m, k)).toBe(expected));
});

describe('properties (fixed minimums, constant APR, no fees)', () => {
  const debtArb = fc.record({
    principal: fc.bigInt({ min: 100n, max: 5_000_000n }),
    bp: fc.integer({ min: 0, max: 3600 }),
    min: fc.bigInt({ min: 100n, max: 200_000n }),
  });
  const apr = (bp: number) => {
    const s = bp.toString().padStart(5, '0');
    return `${s.slice(0, -4)}.${s.slice(-4)}`;
  };
  const scenario = fc.record({
    debts: fc.array(debtArb, { minLength: 1, maxLength: 6 }),
    extra: fc.bigInt({ min: 0n, max: 200_000n }),
  });
  const toInputs = (debts: { principal: bigint; bp: number; min: bigint }[]): DebtInput[] =>
    debts.map((d, i) => ({ id: `d${i}`, principalCents: d.principal, apr: apr(d.bp), minPaymentCents: d.min }));

  it('every row balances, nothing goes negative, principal repaid exactly, monthly payments ≤ pool', () => {
    fc.assert(
      fc.property(scenario, fc.constantFrom<Strategy>('minimum_only', 'snowball', 'avalanche'), ({ debts, extra }, strategy) => {
        const inputs = toInputs(debts);
        const r = planPayoff({ debts: inputs, strategy, extraMonthlyCents: extra, startMonth: '2027-01' });
        if (r.status !== 'paid_off') return;
        const pool = inputs.reduce((a, d) => a + d.minPaymentCents!, 0n) + extra;
        const principalPaid = new Map<string, bigint>();
        for (const m of r.schedule) {
          let monthPaid = 0n;
          for (const d of m.debts) {
            expect(d.openCents + d.interestCents - d.paymentCents).toBe(d.closeCents);
            expect(d.closeCents >= 0n).toBe(true);
            principalPaid.set(d.id, (principalPaid.get(d.id) ?? 0n) + d.principalCents);
            monthPaid += d.paymentCents;
          }
          expect(monthPaid <= pool).toBe(true);
        }
        for (const d of inputs) expect(principalPaid.get(d.id)).toBe(d.principalCents);
        expect(r.totalPaidCents).toBe(inputs.reduce((a, d) => a + d.principalCents, 0n) + r.totalInterestCents);
      }),
      { numRuns: 300 },
    );
  });

  it('more extra never costs more interest or more months', () => {
    fc.assert(
      fc.property(scenario, fc.bigInt({ min: 0n, max: 100_000n }), fc.constantFrom<Strategy>('snowball', 'avalanche'), ({ debts, extra }, more, strategy) => {
        const inputs = toInputs(debts);
        const a = planPayoff({ debts: inputs, strategy, extraMonthlyCents: extra, startMonth: '2027-01' });
        const b = planPayoff({ debts: inputs, strategy, extraMonthlyCents: extra + more, startMonth: '2027-01' });
        if (a.status !== 'paid_off' || b.status !== 'paid_off') return;
        expect(b.months).toBeLessThanOrEqual(a.months);
        expect(b.totalInterestCents <= a.totalInterestCents).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it('avalanche total interest ≤ snowball total interest (within the generator domain)', () => {
    fc.assert(
      fc.property(scenario, ({ debts, extra }) => {
        const inputs = toInputs(debts);
        const av = planPayoff({ debts: inputs, strategy: 'avalanche', extraMonthlyCents: extra, startMonth: '2027-01' });
        const sb = planPayoff({ debts: inputs, strategy: 'snowball', extraMonthlyCents: extra, startMonth: '2027-01' });
        if (av.status !== 'paid_off' || sb.status !== 'paid_off') return;
        // Per-month half-up rounding (≤ 0.5¢ per debt per month in each plan) can flip the order by a
        // few cents when APRs are nearly equal (found 2026-12-11, e.g. 6.57% vs 6.58%: 735¢ vs 734¢).
        // Tolerance = months × debts cents (spec §4.7).
        const months = BigInt(Math.max(av.months, sb.months));
        const tolerance = months * BigInt(inputs.length);
        expect(av.totalInterestCents <= sb.totalInterestCents + tolerance).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it('is deterministic', () => {
    fc.assert(
      fc.property(scenario, ({ debts, extra }) => {
        const input = { debts: toInputs(debts), strategy: 'snowball' as const, extraMonthlyCents: extra, startMonth: '2027-01' };
        expect(planPayoff(input)).toEqual(planPayoff(input));
      }),
      { numRuns: 50 },
    );
  });
});
