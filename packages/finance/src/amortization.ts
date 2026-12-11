/**
 * Level-payment amortization for a single fixed-rate loan.
 * Spec: docs/FINANCIAL_CALCULATION_SPEC.md §1, §4 and fixtures F-01..F-03, F-10.
 * Conventions: monthly periodic rate = APR / 12; interest accrues on the opening balance and is
 * rounded HALF_UP to cents each month; payment at period end; final payment = balance + interest.
 */
import { centsToDec, ceilToCents, Dec, rate as parseRate, roundHalfUpToCents } from './rounding.ts';

export const HORIZON_CAP_MONTHS = 600;

/** Level monthly payment in cents, rounded HALF_UP. `apr` is a decimal string, e.g. "0.06". */
export function levelPaymentCents(principalCents: bigint, apr: string, months: number): bigint {
  if (principalCents <= 0n) throw new Error('Principal must be positive.');
  if (!Number.isInteger(months) || months < 1 || months > HORIZON_CAP_MONTHS) {
    throw new Error(`Term must be a whole number of months from 1 to ${HORIZON_CAP_MONTHS}.`);
  }
  const r = parseRate(apr).div(12);
  const p = centsToDec(principalCents);
  // 0%: round up so the loan finishes within the term (half-up could leave a remainder month).
  if (r.isZero()) return ceilToCents(p.div(months));
  const factor = r.plus(1).pow(months);
  const payment = roundHalfUpToCents(p.times(r).times(factor).div(factor.minus(1)));
  // Tiny loans can round to 0; a payment is never below 1 cent.
  return payment < 1n ? 1n : payment;
}

export interface ScheduleRow {
  readonly month: number;
  readonly openCents: bigint;
  readonly interestCents: bigint;
  readonly paymentCents: bigint;
  readonly principalCents: bigint;
  readonly closeCents: bigint;
}

export type ScheduleResult =
  | {
      readonly status: 'paid_off';
      readonly rows: readonly ScheduleRow[];
      readonly months: number;
      readonly totalInterestCents: bigint;
      readonly totalPaidCents: bigint;
      readonly finalPaymentCents: bigint;
      readonly isEstimate: true;
      readonly assumptions: readonly string[];
    }
  | { readonly status: 'negative_amortization'; readonly isEstimate: true; readonly assumptions: readonly string[] }
  | {
      readonly status: 'horizon_exceeded';
      readonly rows: readonly ScheduleRow[];
      readonly isEstimate: true;
      readonly assumptions: readonly string[];
    };

const ASSUMPTIONS = [
  'Interest is APR ÷ 12 on the opening balance each month, rounded to the cent (half up).',
  'Payment is made on time at the end of each month.',
  'No new charges, fees or rate changes.',
] as const;

/**
 * Month-by-month schedule for a fixed monthly payment. Never loops past the horizon cap.
 * With `termMonths` (a fixed-term loan), the payment in that month is adjusted to clear the
 * balance exactly, as lenders do, so a rounded level payment never spills into a tiny extra month.
 */
export function amortize(
  principalCents: bigint,
  apr: string,
  paymentCents: bigint,
  options: { readonly termMonths?: number } = {},
): ScheduleResult {
  const { termMonths } = options;
  if (termMonths !== undefined && (!Number.isInteger(termMonths) || termMonths < 1 || termMonths > HORIZON_CAP_MONTHS)) {
    throw new Error(`Term must be a whole number of months from 1 to ${HORIZON_CAP_MONTHS}.`);
  }
  if (principalCents <= 0n) throw new Error('Principal must be positive.');
  if (paymentCents <= 0n) throw new Error('Payment must be positive.');
  const r = parseRate(apr).div(12);

  const firstInterest = roundHalfUpToCents(centsToDec(principalCents).times(r));
  if (paymentCents <= firstInterest) {
    return { status: 'negative_amortization', isEstimate: true, assumptions: ASSUMPTIONS };
  }

  const rows: ScheduleRow[] = [];
  let balance = principalCents;
  let totalInterest = 0n;
  let totalPaid = 0n;
  for (let month = 1; month <= HORIZON_CAP_MONTHS; month++) {
    const interest = roundHalfUpToCents(centsToDec(balance).times(r));
    const due = balance + interest;
    const payment = month === termMonths || paymentCents >= due ? due : paymentCents;
    const close = due - payment;
    rows.push({
      month,
      openCents: balance,
      interestCents: interest,
      paymentCents: payment,
      principalCents: payment - interest,
      closeCents: close,
    });
    totalInterest += interest;
    totalPaid += payment;
    balance = close;
    if (balance === 0n) {
      return {
        status: 'paid_off',
        rows,
        months: month,
        totalInterestCents: totalInterest,
        totalPaidCents: totalPaid,
        finalPaymentCents: payment,
        isEstimate: true,
        assumptions:
          termMonths === undefined
            ? ASSUMPTIONS
            : [...ASSUMPTIONS, `The payment in month ${termMonths} is adjusted to clear the remaining balance.`],
      };
    }
  }
  return { status: 'horizon_exceeded', rows, isEstimate: true, assumptions: ASSUMPTIONS };
}

export { Dec };
