/**
 * Money primitives. Spec: docs/FINANCIAL_CALCULATION_SPEC.md §1.
 *
 * - Amounts are integer minor units (cents) held as `bigint`. Never `number`.
 * - Currency is explicit on every value; mixing currencies throws.
 * - Parsing goes string -> cents directly; floats are never involved.
 */

export type Currency = 'USD';

export const SUPPORTED_CURRENCIES: readonly Currency[] = ['USD'];

/** Largest absolute amount accepted anywhere: 10^12 cents ($10 billion). */
export const MAX_ABS_CENTS = 10n ** 12n;

export interface Money {
  readonly cents: bigint;
  readonly currency: Currency;
}

export type MoneyErrorCode =
  | 'invalid_format'
  | 'too_many_decimals'
  | 'out_of_range'
  | 'currency_mismatch'
  | 'unsupported_currency'
  | 'not_bigint';

// No TS parameter properties: keeps the package runnable with Node's built-in type stripping.
export class MoneyError extends Error {
  readonly code: MoneyErrorCode;
  constructor(code: MoneyErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'MoneyError';
  }
}

function assertRange(cents: bigint): void {
  if (cents > MAX_ABS_CENTS || cents < -MAX_ABS_CENTS) {
    throw new MoneyError('out_of_range', 'Amount is outside the supported range.');
  }
}

/** Construct Money from integer cents. Rejects non-bigint input at runtime too. */
export function money(cents: bigint, currency: Currency = 'USD'): Money {
  if (typeof cents !== 'bigint') {
    throw new MoneyError('not_bigint', 'Money must be built from bigint cents.');
  }
  if (!SUPPORTED_CURRENCIES.includes(currency)) {
    throw new MoneyError('unsupported_currency', `Unsupported currency: ${String(currency)}`);
  }
  assertRange(cents);
  return Object.freeze({ cents, currency });
}

export const zero = (currency: Currency = 'USD'): Money => money(0n, currency);

const AMOUNT_PATTERN = /^(\d{1,3}(,\d{3})+|\d+)?(\.(\d*))?$/;

/**
 * Parse a user-typed, unsigned amount string into Money.
 * Accepts "1234.50", "1,234.5", "$12", " 7 ", ".5". Rejects negatives (users pick a type
 * instead of typing a sign), more than 2 decimals, malformed grouping and empty input.
 */
export function parseAmount(input: string, currency: Currency = 'USD'): Money {
  const trimmed = input.trim().replace(/^\$/, '').trim();
  if (trimmed === '' || trimmed === '.') {
    throw new MoneyError('invalid_format', 'Enter an amount.');
  }
  const match = AMOUNT_PATTERN.exec(trimmed);
  if (!match) {
    throw new MoneyError('invalid_format', 'Enter an amount like 1234.56.');
  }
  const whole = (match[1] ?? '0').replaceAll(',', '');
  const fraction = match[4] ?? '';
  if (fraction.length > 2) {
    throw new MoneyError('too_many_decimals', 'Use at most 2 decimal places.');
  }
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0') || '0');
  return money(cents, currency);
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency) {
    throw new MoneyError('currency_mismatch', `Cannot combine ${a.currency} and ${b.currency}.`);
  }
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.cents + b.cents, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.cents - b.cents, a.currency);
}

export function negate(a: Money): Money {
  return money(-a.cents, a.currency);
}

export function sum(values: readonly Money[], currency: Currency = 'USD'): Money {
  return values.reduce((acc, v) => add(acc, v), zero(currency));
}

export function compare(a: Money, b: Money): -1 | 0 | 1 {
  assertSameCurrency(a, b);
  return a.cents < b.cents ? -1 : a.cents > b.cents ? 1 : 0;
}

/**
 * Unsigned decimal string with exactly 2 decimals, e.g. 123450n -> "1234.50".
 * Used for CSV export and DTOs (cents also travel as strings, never JSON numbers).
 */
export function toDecimalString(m: Money): string {
  const abs = m.cents < 0n ? -m.cents : m.cents;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${m.cents < 0n ? '-' : ''}${whole}.${frac}`;
}

/** Display formatting for USD, e.g. 123450n -> "$1,234.50". Sign handling is the caller's choice. */
export function formatUsd(m: Money): string {
  const abs = m.cents < 0n ? -m.cents : m.cents;
  const whole = (abs / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = (abs % 100n).toString().padStart(2, '0');
  return `${m.cents < 0n ? '-' : ''}$${whole}.${frac}`;
}

/**
 * Split `total` into parts proportional to `weights` using the largest-remainder method.
 * The parts always sum exactly to `total`. Ties in remainder go to the earlier index.
 * Spec §1: "Largest-remainder for splitting an amount across lines".
 */
export function allocate(total: Money, weights: readonly bigint[]): Money[] {
  if (weights.length === 0) throw new MoneyError('invalid_format', 'Need at least one weight.');
  if (weights.some((w) => w < 0n)) throw new MoneyError('invalid_format', 'Weights must be ≥ 0.');
  const weightSum = weights.reduce((a, b) => a + b, 0n);
  if (weightSum === 0n) throw new MoneyError('invalid_format', 'Weights must not all be zero.');

  const sign = total.cents < 0n ? -1n : 1n;
  const abs = total.cents * sign;
  const base = weights.map((w) => (abs * w) / weightSum);
  const remainders = weights.map((w, i) => ({ i, r: (abs * w) % weightSum }));
  let leftover = abs - base.reduce((a, b) => a + b, 0n);
  remainders.sort((x, y) => (x.r === y.r ? x.i - y.i : x.r > y.r ? -1 : 1));
  for (const { i } of remainders) {
    if (leftover === 0n) break;
    base[i] = (base[i] ?? 0n) + 1n;
    leftover -= 1n;
  }
  return base.map((c) => money(c * sign, total.currency));
}
