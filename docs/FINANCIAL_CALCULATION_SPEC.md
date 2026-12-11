# Financial Calculation Specification

**Status:** v1, accepted for Phase 1 implementation. Phase 2 sections (§7–§8) are specified but not scheduled. Owner: financial-domain-engineer; reconciled by the Finance Product Architect.
**Last updated:** 2026-12-10
**Applies to:** `packages/finance` (the single authoritative domain layer). The UI formats; it never calculates.

Every output of this engine is deterministic, tested against independently checked fixtures, and — when it depends on assumptions or the future — labelled an **Estimate** with its assumptions. No LLM produces or alters any number.

---

## 1. Global conventions

| Topic | Rule |
|---|---|
| Currency | USD only in MVP. Every amount carries `currency`. Mixing currencies throws. |
| Storage | Integer **minor units (cents)** as Postgres `BIGINT`; in TypeScript a branded `Money { cents: bigint; currency: 'USD' }`. No `number` on any public money API. |
| Input parsing | User strings → cents directly (`"1,234.5"` → `123450n`). Reject > 2 decimals, non-numeric, and values above the cap (10¹² cents). Never `parseFloat`. |
| Rates & intermediate math | `decimal.js` instance cloned locally with precision 34. Rates are stored as decimal strings / `NUMERIC(9,6)` (e.g. APR `0.2499`). |
| Rate types | **APR** (nominal annual, debt), **APY** (effective annual, savings) and **monthly periodic rate** are distinct fields and types. Never inferred from each other silently. |
| Rounding points | Only at: (a) each period's interest accrual, (b) a computed level payment, (c) a required contribution, (d) pro-rata allocation. Nothing else is rounded between steps. Results are never recomputed from display values. |
| Rounding modes | **HALF_UP** (half away from zero) for interest and payments — matches spreadsheet `ROUND`/`PMT`, so fixtures can be checked externally. **CEILING** for required contributions (target is actually reached). **Largest-remainder** for splitting an amount across lines (sum stays exact). |
| Dates | Calendar dates are `DATE` / `'YYYY-MM-DD'` (`Temporal.PlainDate` or polyfill). **Never** `new Date('YYYY-MM-DD')`. "Today" and the current budget month come from the profile's IANA time zone (default `America/New_York`). |
| Month arithmetic | Always `anchor + k months`, clamped to month end (Jan 31 → Feb 28/29 → Mar 31). Never chain from the previous clamped result. |
| Period | Monthly is the only projection period in MVP. |
| Payment timing | End of period. Interest accrues first, then the payment applies. |
| Horizon cap | 600 months (50 years). Beyond → `status: 'horizon_exceeded'` with the partial schedule. |
| Size caps | ≤ 50 debts per scenario; ≤ 50 goals; amounts ≤ 10¹² cents. |
| Result envelope | Every projection returns `{ status, ..., assumptions: string[], isEstimate: true, specVersion }`. |

---

## 2. Core semantics

### 2.1 Accounts and sign convention
- `kind`: `asset` (checking, savings, cash, investment, property, other) or `liability` (credit card, loan, mortgage, other).
- **Storage is one signed axis:** a transaction's `amount_cents` is the change to *that account's* balance. Assets carry positive balances; liabilities carry negative balances (owed). Net worth is therefore a plain sum.
- **Display is unsigned:** users choose a type and enter positive amounts. Liabilities show as a positive "owed" figure. The debt engine works with positive principal and converts only at its boundary.

### 2.2 Transaction types
| Type | Meaning | Counts in cash flow / budget? | Counts in balances & net worth? |
|---|---|---|---|
| `income` | Inflow in an income category | Yes (income) | Yes |
| `expense` | Outflow in an expense category; **refunds** are positive amounts in the original expense category and reduce spending | Yes (expense) | Yes |
| `transfer` | Two linked legs (shared `transfer_group_id`) in two of the user's accounts, equal and opposite. Card payments and loan principal payments are transfers. | **No** | Yes |
| `adjustment` | Reconciles the computed balance to a user-entered balance ("Update balance"); also the opening balance | **No** | Yes |

- **Account balance as of D** = Σ `amount_cents` of all non-deleted transactions on that account dated ≤ D (opening balance and adjustments included).
- **"Update balance"** (the main way users keep balances current) creates an `adjustment` for the difference, visibly labelled. This reconciles the UX "balance snapshot" model with a transaction-sourced ledger.
- **Splits:** one parent with N category lines; `Σ lines = parent amount` exactly (bigint). MVP splits are category-only (no transfer lines).
- **Credit-card spending** is an expense on the card account on the purchase date. Paying the card is a transfer. This prevents double counting.
- **Debt interest and fees,** if the user records them, are `expense` transactions on the liability in system categories *Interest* and *Fees*. If the user only updates the balance, the change is an adjustment and is excluded from spending (documented in the UI).

### 2.3 Categories
Two-level tree. Each category has `group: income | expense` and `essential: boolean` (used by the emergency-fund helper). System categories (Interest, Fees, Uncategorized) cannot be deleted.

---

## 3. Budget and cash flow (MVP)

1. **Budget period:** a calendar month `YYYY-MM` in the profile time zone. A transaction belongs to the month containing its `date` (time of day is not stored).
2. **Income (month)** = Σ income transactions. **Expense (month)** = net Σ of expense transactions (refunds reduce it). Transfers and adjustments are excluded.
3. **Net cash flow** = income − expense.
4. **Category remaining** = budgeted − net spent. Over plan is shown as a positive "over plan by" amount.
5. **Rollover:** **off** in MVP — every category resets monthly. (Per-category carry-forward is backlog.)
6. **Left to budget** = planned income − Σ budgeted lines (including savings and extra-debt lines).
7. **Planned income for irregular earners:** the user sets it; the UI may suggest the lowest of the last 3 complete months (computed by this engine).
8. **Dashboard "This month"** = actual income, actual expense, planned expense, and `planned income − actual expense` labelled "Left".
9. **"Cash out to debt"** may be displayed on the cash-flow view as an informational line (transfers to liability accounts); it is not budget spending.

---

## 4. Debt payoff (MVP)

### 4.1 Inputs
Per debt: `id`, `principalCents > 0`, `apr` (0 ≤ APR ≤ 1.0), `minPaymentCents > 0` (fixed), `dueDay` (1–31, informational in MVP). Scenario: `strategy ∈ {minimum_only, snowball, avalanche, custom}`, `extraMonthlyCents ≥ 0`, `startMonth 'YYYY-MM'`, `customOrder` (required for custom).

### 4.2 Monthly algorithm
For month k = 1…600, for every open debt:
1. `interest = round_half_up(openBalance × APR / 12)`.
2. Budget pool = Σ minimums of all debts in the scenario + extra (for every strategy except minimum-only).
3. Pay each open debt `min(minPayment, open + interest)`.
4. Leftover pool (extra + minimums freed by paid-off debts + unused final-payment amounts) goes to the **top-priority open debt**, cascading down the order **within the same month**.
5. `close = open + interest − payment`. **Invariant (exact):** `open + interest − payment = close` and `close ≥ 0`.
6. Stop when all debts close at 0.

**Minimum-only baseline:** each debt pays its own minimum; no rollover; a paid-off debt's minimum leaves the plan.

### 4.3 Order (locked at scenario start)
- **Snowball:** lowest balance first; ties → higher APR; then `debtId` ascending.
- **Avalanche:** highest APR first; ties → lower balance; then `debtId` ascending.
- **Custom:** user's list; must contain each debt exactly once.

### 4.4 Failure states (never loop, never return an infinite date)
| Condition | Result |
|---|---|
| Budget pool < Σ minimums | `insufficient_budget` |
| Minimum-only: a debt's minimum ≤ its month-1 interest. Any strategy: the whole pool ≤ Σ month-1 interest | `negative_amortization` + debt id(s) ("At this payment the balance won't go down") |
| Snowball/avalanche/custom: a lower-priority debt's minimum ≤ its interest while others are prioritized | Plan still runs (the debt grows until money rolls to it); result carries a per-debt `warning: 'grows_before_focus'` shown to the user. Ends in `horizon_exceeded` if it never recovers. |
| Not paid off within 600 months | `horizon_exceeded` + partial schedule |
| Missing APR or minimum | `missing_inputs` + list (UI shows "Needs: …") |

### 4.5 Output contract
`{ status, months, debtFreeMonth, payoffMonthByDebt, totalInterestCents, totalPaidCents, schedule: [{ month, debts: [{ id, open, interest, payment, principal, close }] }], baselineComparison: { interestSavedCents, monthsSaved }, assumptions[], isEstimate: true, specVersion }`

### 4.6 Stated assumptions (shown in UI)
- Interest computed monthly as APR ÷ 12 on the opening balance. **Real card issuers usually charge daily on the average daily balance with statement cycles and grace periods; results can differ by a few dollars a month.** (Daily-rate engine: Phase 2.)
- Fixed minimum payments. **Real card minimums usually fall as the balance falls, so minimum-only projections here are optimistic.** (Percentage-of-balance minimums: Phase 2.)
- No new charges, fees, promotional rates or rate changes.
- Payment on time at month end.

### 4.7 Properties that must hold (fast-check), within the assumptions above
- For each paid-off debt, Σ principal = starting principal, exactly.
- Total paid = principal + interest. No negative balance. Allocations each month ≤ pool.
- Interest and months are non-increasing as extra increases.
- At APR 0: interest = 0; minimum-only months = ⌈balance ÷ payment⌉.
- `avalanche.totalInterest ≤ snowball.totalInterest` and ≤ any custom order — asserted **only** within the generator domain above (fixed minimums, constant APR, no fees, sufficient budget), with a rounding tolerance of **months × number of debts cents**. Evidence (2026-12-11 property runs): when APRs differ by 0.01 percentage point, monthly half-up rounding made avalanche cost 1–2¢ more than snowball (e.g. 6.57% vs 6.58%: 735¢ vs 734¢). The UI must therefore not claim avalanche is cheaper when the difference is within this tolerance; it shows "about the same". A counterexample becomes a fixture and an investigation, never a silenced test.
- Same input → same output.

---

## 5. Savings goals (MVP)

- **Inputs:** `targetCents`, `currentCents` (sum of linked accounts' balances or a manual funded amount), optional `targetDate`, optional `plannedMonthlyCents`, optional rate given **either** as `apy` **or** as `aprMonthlyCompounding` (separate fields, never both).
- **Monthly rate:** APY → `i = (1 + APY)^(1/12) − 1` (decimal). APR → `i = APR / 12`. None → `i = 0`.
- **Contributions** at period end.
- **Required monthly contribution** for n months to the target month:
  `C = ceil_to_cent( (Target − PV·(1+i)^n) · i / ((1+i)^n − 1) )`; for i = 0: `ceil_to_cent((Target − PV) / n)`.
  - C ≤ 0 → `already_met`. n ≤ 0 → `target_date_passed`.
- **Projected completion** with a planned contribution: simulate monthly (interest rounded half-up each month) until balance ≥ target; return the month and the size of the final contribution. Contribution 0 and i = 0 → `unreachable`. Cap 600 months.
- **Progress** = current ÷ target, displayed as a whole percent (floored so 99.6% never shows "100%").
- **Emergency-fund helper:** `N × average monthly essential spending`, average over the last 3 complete months of essential-category net expense, or a user override. N is the user's choice; the UI shows 3–6 as a commonly cited range, explicitly not advice.
- **Sinking fund:** a goal with a target date and (optionally) recurring due date; same math.

---

## 6. Net worth (MVP)
`netWorth(D) = Σ balances(D)` across all non-archived accounts (assets positive, liabilities negative). Displayed as Assets, Owed and Net. Each account shows its last-updated date; the dashboard shows the oldest. Manual asset values (e.g. a home, Phase 2) carry their own as-of date. Snapshots for trend charts are derived and regenerable, never the source of truth.

---

## 7. Home-purchase planner (Phase 2 — specified, not scheduled)

**Inputs:** target price; down payment (% or $); closing costs (% or $) and credits; interest rate (APR) and term (years); annual property tax; annual homeowner's insurance; monthly HOA; PMI annual rate (used only while LTV > 80%); moving costs; reserve months; current savings earmarked; target purchase month; gross monthly income (optional); the user's chosen housing-cost ratio (optional).

**Formulas:**
- Loan `L = price − down`. Monthly P&I `M = L·r / (1 − (1+r)^−n)`, `r = APR/12`, `n = years × 12`; r = 0 → `L/n`. Rounded half-up.
- PMI (monthly) = `round_half_up(L × pmiRate / 12)` while LTV > 80%; ending at 78% LTV of original value is an **assumption** shown to the user.
- **Cash to close** = down + closing costs − credits.
- **Total cash needed** = cash to close + moving costs + reserves (reserve months × monthly housing cost).
- **Monthly housing cost** = P&I + tax/12 + insurance/12 + PMI + HOA. Maintenance is a separate, user-set line.
- **Funding gap** = total cash needed − earmarked savings; required monthly saving to target month uses §5.
- **Housing ratio** = monthly housing cost ÷ gross monthly income, compared with the user's chosen ratio. UI copy: "Not a lender pre-approval or affordability guarantee."

**Outputs:** cash to close, total cash needed, monthly housing cost breakdown, funding gap, monthly saving needed, projected ready month, ratio comparison; best/base/conservative scenarios on rate and price.

## 8. Family / child planner (Phase 2 — specified, not scheduled)

**Inputs:** dated one-time costs; recurring costs with start/end month (childcare by age band, insurance premium change, supplies); parental leave as N weeks at X% of income per earner; optional annual inflation % (off by default, applied once per year on anniversary); education-savings goal (uses §5).
**Outputs:** month-by-month cash-flow change timeline, total cost over the horizon, funding gap, required savings, best/base/conservative comparison.
**Rule:** any benchmark default (e.g. childcare cost) must show its source and date and be editable. No generic number is presented as applying to the user.

---

## 9. Reference examples

"Checked" means computed by hand and re-computed by a second, independent decimal implementation (PowerShell `[decimal]`, 2026-12-10). **External** means it still needs verification in a spreadsheet (`PMT`/`IPMT` with per-row `ROUND`) or a public calculator by a reviewer other than the engine author before it becomes a release fixture.

| # | Case | Expected | Status |
|---|---|---|---|
| F-01 | Loan $10,000, 6% APR, 36 mo — level payment | $304.22 (PMT = 304.2194) | Checked; External: `=PMT(0.005,36,-10000)` |
| F-02 | F-01 schedule with $304.22/mo | Month 1: interest $50.00, principal $254.22. 36 months, final payment **$304.18**, total interest **$951.88** | Checked (two implementations); External |
| F-03 | $1,000, 12% APR, $300/mo | Closes 710.00 → 417.10 → 121.27; month 4 interest $1.21, final payment **$122.48**; total interest **$22.48** | Checked (two implementations) |
| F-04 | Snowball vs avalanche, 3 months. A = $1,000 @ 10%, min $30; B = $3,000 @ 24%, min $90; budget $300 | Snowball closes: A 798.33 / 594.98 / 389.94; B 2,970.00 / 2,939.40 / 2,908.19; 3-mo interest **$198.13**. Avalanche closes: A 978.33 / 956.48 / 934.45; B 2,790.00 / 2,575.80 / 2,357.32; 3-mo interest **$191.77** | Checked by hand; External |
| F-05 | $5,000 @ 24% APR, min $90, minimum-only | Interest $100.00 > $90 → `negative_amortization` | Checked |
| F-06 | Savings: target $12,000, current $2,000, 24 mo, 0% | **$416.67** (ceiling; overshoot $0.08) | Checked |
| F-07 | Same goal at 4% APY | i = 0.0032737398…; **$394.65** | Checked; External: `=PMT(1.04^(1/12)-1,24,-2000,12000)` |
| F-08 | Projected date: target $5,000, current $500, $350/mo, 0% | **13 months**, final contribution **$300** | Checked |
| F-09 | Emergency fund: essentials $3,250 × 6 | **$19,500** | Checked |
| F-10 | Mortgage $300,000, 6.5%, 30 yr (Phase 2) | P&I **$1,896.20**; with tax $4,800/yr, insurance $1,800/yr, HOA $50 → **$2,496.20**/mo | Checked; External: `=PMT(0.065/12,360,-300000)` + CFPB/public calculator |
| F-11 | Month-end clamping | 2027-01-31 → 2027-02-28 → 2027-03-31; 2028-01-31 → 2028-02-29 | Checked |
| F-13 | Level payment edge cases (found by property tests, 2026-12-11) | 0% APR: payment rounds **up** (`$1,000 / 3 → $333.34`, 3 months). A computed payment is never below 1¢. A rounded-down level payment can leave a few cents after the term ($30,000 @ 24.99%, 60 mo → $880.36/mo leaves a 61st payment of $0.38). **Rule: for a fixed-term loan, the payment in the final term month is adjusted to clear the balance** (as lenders do), so the term is exact. Open-ended payoff plans (user-chosen payments) have no term and keep the "balance + interest" final payment. | Tested in `packages/finance` |
| F-12 | Budget month boundary | A transaction dated 2026-11-30 belongs to November regardless of entry time; transfers excluded from both months' totals | To write with first budget code |

### Calculations that require independent reference fixtures before release
Debt payoff (all four strategies, ≥ 3 externally verified fixtures each, including a single-debt case, a 0% APR case, and a tie-break case); level-payment amortization; savings required contribution (with and without APY); projected completion; budget/cash-flow monthly totals with transfers and refunds; net worth with liabilities; CSV export amounts (round-trip cents ↔ text). Phase 2: mortgage P&I, PMI, cash to close, family timeline.

Fixture format and verification rules: see TECHNICAL_ARCHITECTURE §7 (one JSON per case with `conventions`, `inputs`, `expected`, `provenance`, `verifiedBy`, `verifiedAt`; CI rejects a fixture verified by its own author).

---

## 10. Top calculation risks (ranked) and controls

| # | Risk | Control |
|---|---|---|
| 1 | Floats leak in via JSON, form input, `Math.pow`, `parseFloat` | bigint at every boundary; lint rule banning `number` arithmetic on money and `parseFloat` in `packages/finance`; tests reject `number` money; JSON serializes cents as strings |
| 2 | Transfers / card payments double counted | Transfer type with linked legs; fixtures F-12 and card-purchase-then-payment case |
| 3 | Liability sign errors | Single signed axis in storage; conversion only at engine boundary; property tests |
| 4 | Time-zone date shifts | Plain dates only; injected clock; ban `new Date('YYYY-MM-DD')` |
| 5 | Infinite payoff loops | Failure states §4.4; horizon cap; property test |
| 6 | Recomputing from rounded display values / mismatched rounding | Rounding only at defined points; UI only formats |
| 7 | Final-payment leftovers lost | Same-month cascade; invariant tests |
| 8 | Users compare APR/12 results to statements | Visible assumptions §4.6 |
| 9 | Non-deterministic order | Locked order with documented tie-breaks; stable sort test |
| 10 | Goals miss by a cent; APY vs APR confusion | Ceiling rounding; separate typed rate fields |

---

## 11. AI boundary
AI features (Phase 5) may explain an engine result and its assumptions. They may not create, alter or estimate a number, fill in a missing input, or initiate an action. Any number shown next to AI text must come from this engine's output for the same inputs.
