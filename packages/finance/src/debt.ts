/**
 * Multi-debt payoff engine: minimum-only, snowball, avalanche, custom order.
 * Spec: docs/FINANCIAL_CALCULATION_SPEC.md §4 (conventions §1). Fixtures: F-04, F-05.
 *
 * Each month, for every open debt: interest = round_half_up(open × APR/12); then payments at period end.
 * Minimum-only: each debt pays its own minimum (capped at what is due); no rollover.
 * Strategies: pool = Σ all minimums + extra (constant every month). Each open debt gets its minimum
 * (capped), then everything left cascades down the priority order within the same month.
 */
import { HORIZON_CAP_MONTHS } from './amortization.ts';
import { centsToDec, rate as parseRate, roundHalfUpToCents } from './rounding.ts';

export type Strategy = 'minimum_only' | 'snowball' | 'avalanche' | 'custom';

export interface DebtInput {
  readonly id: string;
  readonly principalCents: bigint;
  /** Decimal string, e.g. "0.2499". Null when the user hasn't entered it. */
  readonly apr: string | null;
  readonly minPaymentCents: bigint | null;
}

export interface PayoffInput {
  readonly debts: readonly DebtInput[];
  readonly strategy: Strategy;
  readonly extraMonthlyCents: bigint;
  /** First projected month, 'YYYY-MM'. */
  readonly startMonth: string;
  /** Required for 'custom': every debt id exactly once, highest priority first. */
  readonly customOrder?: readonly string[];
}

export interface DebtMonthRow {
  readonly id: string;
  readonly openCents: bigint;
  readonly interestCents: bigint;
  readonly paymentCents: bigint;
  readonly principalCents: bigint;
  readonly closeCents: bigint;
}

export interface PayoffMonth {
  readonly month: string;
  readonly debts: readonly DebtMonthRow[];
}

interface Common {
  readonly isEstimate: true;
  readonly assumptions: readonly string[];
  readonly specVersion: '1';
}

export type PayoffResult =
  | (Common & {
      readonly status: 'paid_off';
      readonly strategy: Strategy;
      readonly order: readonly string[];
      readonly months: number;
      readonly debtFreeMonth: string;
      readonly payoffMonthByDebt: Readonly<Record<string, string>>;
      readonly totalInterestCents: bigint;
      readonly totalPaidCents: bigint;
      readonly schedule: readonly PayoffMonth[];
      /** Debts whose minimum doesn't cover interest while other debts are prioritized. */
      readonly warnings: readonly { readonly id: string; readonly code: 'grows_before_focus' }[];
      /** Null for the minimum-only plan itself, or when the baseline never pays off. */
      readonly baselineComparison: { readonly interestSavedCents: bigint; readonly monthsSaved: number } | null;
    })
  | (Common & { readonly status: 'missing_inputs'; readonly missing: readonly { id: string; fields: string[] }[] })
  | (Common & { readonly status: 'negative_amortization'; readonly debtIds: readonly string[] })
  | (Common & { readonly status: 'horizon_exceeded'; readonly schedule: readonly PayoffMonth[] });

export const MAX_DEBTS = 50;

const ASSUMPTIONS = [
  'Interest is APR ÷ 12 on each opening balance, rounded to the cent (half up). Card issuers usually charge daily interest, so real statements can differ by a few dollars a month.',
  'Minimum payments are fixed. Real card minimums usually fall as the balance falls, so minimum-only projections here are optimistic.',
  'No new charges, fees, promotional rates or rate changes.',
  'Payments are made on time at the end of each month.',
] as const;

const common: Common = { isEstimate: true, assumptions: ASSUMPTIONS, specVersion: '1' };

/** 'YYYY-MM' + k months. */
export function addMonths(yyyyMm: string, k: number): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(yyyyMm);
  if (!m) throw new Error('Month must look like 2027-01.');
  const index = Number(m[1]) * 12 + (Number(m[2]) - 1) + k;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}

interface Debt {
  readonly id: string;
  readonly principal: bigint;
  readonly apr: string;
  readonly monthlyRate: ReturnType<typeof parseRate>;
  readonly min: bigint;
}

function validate(input: PayoffInput): void {
  if (input.debts.length === 0) throw new Error('Add at least one debt.');
  if (input.debts.length > MAX_DEBTS) throw new Error(`At most ${MAX_DEBTS} debts.`);
  if (input.extraMonthlyCents < 0n) throw new Error('Extra payment cannot be negative.');
  addMonths(input.startMonth, 0);
  const ids = new Set<string>();
  for (const d of input.debts) {
    if (ids.has(d.id)) throw new Error(`Duplicate debt id ${d.id}.`);
    ids.add(d.id);
    if (d.principalCents <= 0n) throw new Error('Each debt balance must be positive.');
    if (d.minPaymentCents !== null && d.minPaymentCents <= 0n) throw new Error('Minimum payment must be positive.');
  }
  if (input.strategy === 'custom') {
    const order = input.customOrder ?? [];
    if (order.length !== ids.size || new Set(order).size !== order.length || order.some((id) => !ids.has(id))) {
      throw new Error('Custom order must list every debt exactly once.');
    }
  }
}

/** Priority order, locked at scenario start. Tie-breaks per spec §4.3. */
export function priorityOrder(
  debts: readonly { id: string; principal: bigint; apr: string }[],
  strategy: Strategy,
  customOrder?: readonly string[],
): string[] {
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const cmpBig = (a: bigint, b: bigint) => (a < b ? -1 : a > b ? 1 : 0);
  const cmpRate = (a: string, b: string) => parseRate(a).comparedTo(parseRate(b));
  const list = [...debts];
  switch (strategy) {
    case 'snowball':
      list.sort((a, b) => cmpBig(a.principal, b.principal) || -cmpRate(a.apr, b.apr) || byId(a, b));
      return list.map((d) => d.id);
    case 'avalanche':
      list.sort((a, b) => -cmpRate(a.apr, b.apr) || cmpBig(a.principal, b.principal) || byId(a, b));
      return list.map((d) => d.id);
    case 'custom':
      return [...(customOrder ?? [])];
    case 'minimum_only':
      list.sort(byId);
      return list.map((d) => d.id);
  }
}

export function planPayoff(input: PayoffInput): PayoffResult {
  validate(input);

  const missing = input.debts
    .map((d) => ({
      id: d.id,
      fields: [...(d.apr === null ? ['apr'] : []), ...(d.minPaymentCents === null ? ['minPayment'] : [])],
    }))
    .filter((m) => m.fields.length > 0);
  if (missing.length > 0) return { ...common, status: 'missing_inputs', missing };

  const debts: Debt[] = input.debts.map((d) => ({
    id: d.id,
    principal: d.principalCents,
    apr: d.apr as string,
    monthlyRate: parseRate(d.apr as string).div(12),
    min: d.minPaymentCents as bigint,
  }));
  const interestOn = (d: Debt, balance: bigint) => roundHalfUpToCents(centsToDec(balance).times(d.monthlyRate));

  // Failure states (spec §4.4), evaluated on month 1.
  const firstInterest = new Map(debts.map((d) => [d.id, interestOn(d, d.principal)]));
  const pool = debts.reduce((a, d) => a + d.min, 0n) + input.extraMonthlyCents;
  if (input.strategy === 'minimum_only') {
    const stuck = debts.filter((d) => d.min <= (firstInterest.get(d.id) ?? 0n)).map((d) => d.id);
    if (stuck.length > 0) return { ...common, status: 'negative_amortization', debtIds: stuck };
  } else {
    const totalInterest = [...firstInterest.values()].reduce((a, b) => a + b, 0n);
    if (pool <= totalInterest) return { ...common, status: 'negative_amortization', debtIds: debts.map((d) => d.id) };
  }
  const order = priorityOrder(debts, input.strategy, input.customOrder);
  // The first debt in the order receives the extra, so only lower-priority debts can grow.
  const warnings =
    input.strategy === 'minimum_only'
      ? []
      : debts
          .filter((d) => d.id !== order[0] && d.min <= (firstInterest.get(d.id) ?? 0n))
          .map((d) => ({ id: d.id, code: 'grows_before_focus' as const }));
  const byId = new Map(debts.map((d) => [d.id, d]));
  const balance = new Map(debts.map((d) => [d.id, d.principal]));
  const payoffMonthByDebt: Record<string, string> = {};
  const schedule: PayoffMonth[] = [];
  let totalInterest = 0n;
  let totalPaid = 0n;

  for (let k = 0; k < HORIZON_CAP_MONTHS; k++) {
    const month = addMonths(input.startMonth, k);
    const open = order.filter((id) => (balance.get(id) ?? 0n) > 0n);
    const due = new Map<string, bigint>();
    const interest = new Map<string, bigint>();
    for (const id of open) {
      const d = byId.get(id)!;
      const i = interestOn(d, balance.get(id)!);
      interest.set(id, i);
      due.set(id, balance.get(id)! + i);
    }

    const paid = new Map<string, bigint>(open.map((id) => [id, 0n]));
    let leftover = input.strategy === 'minimum_only' ? 0n : pool;
    for (const id of open) {
      const minPay = byId.get(id)!.min < due.get(id)! ? byId.get(id)!.min : due.get(id)!;
      paid.set(id, minPay);
      if (input.strategy !== 'minimum_only') leftover -= minPay;
    }
    for (const id of open) {
      if (leftover <= 0n) break;
      const room = due.get(id)! - paid.get(id)!;
      const add = leftover < room ? leftover : room;
      paid.set(id, paid.get(id)! + add);
      leftover -= add;
    }

    const rows: DebtMonthRow[] = [];
    for (const id of open) {
      const pay = paid.get(id)!;
      const i = interest.get(id)!;
      const close = due.get(id)! - pay;
      rows.push({ id, openCents: balance.get(id)!, interestCents: i, paymentCents: pay, principalCents: pay - i, closeCents: close });
      balance.set(id, close);
      totalInterest += i;
      totalPaid += pay;
      if (close === 0n) payoffMonthByDebt[id] = month;
    }
    schedule.push({ month, debts: rows });

    if ([...balance.values()].every((b) => b === 0n)) {
      const baseline =
        input.strategy === 'minimum_only' ? null : planPayoff({ ...input, strategy: 'minimum_only', customOrder: [] });
      return {
        ...common,
        status: 'paid_off',
        strategy: input.strategy,
        order,
        months: k + 1,
        debtFreeMonth: month,
        payoffMonthByDebt,
        totalInterestCents: totalInterest,
        totalPaidCents: totalPaid,
        schedule,
        warnings,
        baselineComparison:
          baseline && baseline.status === 'paid_off'
            ? { interestSavedCents: baseline.totalInterestCents - totalInterest, monthsSaved: baseline.months - (k + 1) }
            : null,
      };
    }
  }
  return { ...common, status: 'horizon_exceeded', schedule };
}
