import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  add,
  allocate,
  formatUsd,
  MAX_ABS_CENTS,
  money,
  MoneyError,
  parseAmount,
  subtract,
  sum,
  toDecimalString,
} from '../src/index.ts';

const cents = (m: { cents: bigint }) => m.cents;

describe('parseAmount', () => {
  it.each([
    ['1234.50', 123450n],
    ['1,234.5', 123450n],
    ['1234', 123400n],
    ['$12', 1200n],
    [' 7 ', 700n],
    ['.5', 50n],
    ['0.01', 1n],
    ['0', 0n],
    ['1,000,000.99', 100000099n],
  ])('parses %s', (input, expected) => {
    expect(cents(parseAmount(input))).toBe(expected);
  });

  it.each(['', '.', 'abc', '-5', '1.234', '12,34', '1,2345', '1e5', '1.2.3', 'NaN', '٣'])(
    'rejects %s',
    (input) => {
      expect(() => parseAmount(input)).toThrow(MoneyError);
    },
  );

  it('rejects more than 2 decimals with a specific code', () => {
    try {
      parseAmount('1.005');
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as MoneyError).code).toBe('too_many_decimals');
    }
  });

  it('rejects amounts above the cap', () => {
    expect(() => parseAmount('10000000000.01')).toThrow(MoneyError);
    expect(cents(parseAmount('10000000000.00'))).toBe(MAX_ABS_CENTS);
  });
});

describe('money construction and arithmetic', () => {
  it('rejects JS numbers at runtime', () => {
    expect(() => money(1.5 as unknown as bigint)).toThrow(MoneyError);
  });

  it('adds and subtracts exactly where floats fail', () => {
    // 0.1 + 0.2 in cents
    expect(cents(add(money(10n), money(20n)))).toBe(30n);
    expect(cents(subtract(money(30n), money(10n)))).toBe(20n);
  });

  it('sums many small amounts exactly', () => {
    expect(cents(sum(Array.from({ length: 1000 }, () => money(1n))))).toBe(1000n);
  });
});

describe('formatting', () => {
  it.each([
    [123450n, '1234.50', '$1,234.50'],
    [5n, '0.05', '$0.05'],
    [-123450n, '-1234.50', '-$1,234.50'],
    [0n, '0.00', '$0.00'],
  ])('%s cents', (c, decimal, usd) => {
    expect(toDecimalString(money(c))).toBe(decimal);
    expect(formatUsd(money(c))).toBe(usd);
  });

  it('round-trips parse(toDecimalString(x)) for non-negative cents', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 0n, max: MAX_ABS_CENTS }), (c) => {
        expect(cents(parseAmount(toDecimalString(money(c))))).toBe(c);
      }),
      { numRuns: 1000 },
    );
  });
});

describe('allocate (largest remainder)', () => {
  it('splits $100.00 three ways exactly', () => {
    expect(allocate(money(10000n), [1n, 1n, 1n]).map(cents)).toEqual([3334n, 3333n, 3333n]);
  });

  it('handles negative totals', () => {
    expect(allocate(money(-100n), [1n, 2n]).map(cents)).toEqual([-33n, -67n]);
  });

  it('always sums to the total and never deviates by more than 1 cent from the exact share', () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: -MAX_ABS_CENTS, max: MAX_ABS_CENTS }),
        fc.array(fc.bigInt({ min: 0n, max: 10n ** 6n }), { minLength: 1, maxLength: 20 }).filter((w) =>
          w.some((x) => x > 0n),
        ),
        (total, weights) => {
          const parts = allocate(money(total), weights);
          expect(parts.reduce((a, p) => a + p.cents, 0n)).toBe(total);
          const ws = weights.reduce((a, b) => a + b, 0n);
          parts.forEach((p, i) => {
            const exactTimesWs = total * (weights[i] ?? 0n);
            const diff = p.cents * ws - exactTimesWs;
            expect(diff < 0n ? -diff : diff).toBeLessThanOrEqual(ws);
          });
        },
      ),
      { numRuns: 1000 },
    );
  });
});
