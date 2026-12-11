/**
 * Decimal arithmetic and the only sanctioned rounding points.
 * Spec: docs/FINANCIAL_CALCULATION_SPEC.md §1 (HALF_UP for interest/payments, CEILING for required contributions).
 */
import DecimalLib from 'decimal.js';

/** Local Decimal constructor: precision 34, never mutate the global config. */
export const Dec = DecimalLib.clone({ precision: 34, rounding: DecimalLib.ROUND_HALF_UP });
export type Dec = InstanceType<typeof Dec>;

export function centsToDec(cents: bigint): Dec {
  return new Dec(cents.toString());
}

/** Parse a rate given as a decimal string, e.g. "0.2499". Rejects JS numbers to keep floats out. */
export function rate(value: string): Dec {
  if (typeof value !== 'string' || !/^\d+(\.\d+)?$/.test(value)) {
    throw new Error('Rate must be a non-negative decimal string such as "0.0650".');
  }
  return new Dec(value);
}

/** Round a decimal number of cents to an integer, half away from zero. */
export function roundHalfUpToCents(cents: Dec): bigint {
  return BigInt(cents.toDecimalPlaces(0, Dec.ROUND_HALF_UP).toFixed(0));
}

/** Round a decimal number of cents up (towards +infinity). Used for required contributions. */
export function ceilToCents(cents: Dec): bigint {
  return BigInt(cents.toDecimalPlaces(0, Dec.ROUND_CEIL).toFixed(0));
}
