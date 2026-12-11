# Product Requirements — MVP (Phase 1)

**Status:** v1 draft for owner sign-off. Owner: Finance Product Architect.
**Last updated:** 2026-12-10
**Related:** PRODUCT_VISION.md · INFORMATION_ARCHITECTURE.md · FINANCIAL_CALCULATION_SPEC.md · DATA_MODEL.md · THREAT_MODEL.md · TECHNICAL_ARCHITECTURE.md · ROADMAP.md

> **Evidence status:** No user research, market data or legal review exists yet. Every user group, need and success target below is an **assumption** labelled with how it will be validated. Nothing here claims regulatory compliance.

---

## 1. Purpose and positioning

**Purpose:** A calm financial command center that shows a person where their money stands this month, what needs attention, and the next useful step — then helps them pay down debt and build savings with transparent, deterministic projections.

**Positioning (hypothesis):** For people who want more than a spending tracker but don't want a spreadsheet, this is a manual-first, private-by-default planner that connects the monthly budget, savings goals and debt payoff in one place, and later extends to life plans (home, family) and private partner collaboration. Unlike aggregator-first apps, it works fully without linking a bank and shows every assumption behind its numbers.

**Not:** a bank, lender, adviser, credit service or investment tool. The app is educational planning and tracking software; it gives no individualized financial, tax, legal or investment advice and guarantees no outcome.

---

## 2. User groups and jobs-to-be-done (hypotheses)

| ID | Group | Job-to-be-done | MVP activation signal | How we validate |
|---|---|---|---|---|
| H1 | **Getting started** | "Show me where my money goes and stop me running short before payday." | Sees a monthly surplus/shortfall after adding income + ≥ 3 expenses | 5–8 interviews + first-session prototype test |
| H2 | **Paying down debt** | "Give me a payoff plan I can stick to, with a real date." | Saves a debt plan | Prototype test of the strategy comparison: do they understand and choose? |
| H3 | **Irregular income** | "Plan a month without knowing exactly what I'll earn." | Sets planned income using the "it varies" path | Interviews; test "typical vs low month" framing |
| H4 | **Juggling many things** | "See everything in one place and know what's set aside for what." | ≥ 3 accounts and ≥ 1 goal | Setup task test + desirability survey |
| H5 | **Milestone planner** (home, kids) | "Am I on track for a big life change?" | Creates a savings goal for the milestone (MVP); uses planners in Phase 2 | Goal-purpose survey; drives Phase 2 priority |

Primary MVP focus: **H1 and H2**, with H3/H4 supported by the same features. The app never assumes marriage, children, home ownership, stable salary or traditional banking.

---

## 3. Core journeys and user stories

Journeys J1–J6 are detailed in INFORMATION_ARCHITECTURE §4.

**Account & security**
- US-01 As a new user, I can sign up with email and password and must verify my email before entering financial data.
- US-02 I can turn on an authenticator-app (TOTP) second factor, see my active sessions and sign out everywhere.
- US-03 I can change my password and email; sensitive changes ask me to re-authenticate.

**Onboarding & dashboard**
- US-04 In under 3 minutes I can enter my take-home income and a few regular expenses and see this month's planned surplus or shortfall.
- US-05 My dashboard shows this month's position, up to 3 next actions, budget status, goals, debt and net position — each labelled actual or estimate.

**Accounts, balances, transactions**
- US-06 I can add asset and liability accounts with an opening balance and date.
- US-07 I can update an account's balance; the app records a visible adjustment.
- US-08 I can add, edit, split and delete income, expense and transfer transactions; transfers between my accounts never count as income or spending.
- US-09 I can set up recurring income and expenses that pre-fill my budget (they never create transactions on their own).

**Budget & cash flow**
- US-10 I can plan amounts per category for a month and see planned vs actual and what's left.
- US-11 I can see monthly income, expenses and net cash flow, excluding transfers and balance adjustments.

**Savings goals**
- US-12 I can create an emergency fund, sinking fund or custom goal with a target and optional date and see the required monthly amount or projected completion month.
- US-13 I can fund a goal from linked savings accounts or by logging contributions.

**Debt**
- US-14 I can record debts with balance, APR, minimum payment and due day.
- US-15 I can compare minimum-only, snowball, avalanche and my own order with an extra monthly amount, and see payoff month, total interest and savings vs minimum-only.
- US-16 I can save a plan and see a month-by-month schedule; every figure states its assumptions.

**Data control**
- US-17 I can export all my data as CSV files.
- US-18 I can permanently delete my account and data after re-authenticating, with an offer to export first and a clear statement of what happens to backups.

---

## 4. MVP scope

**In scope (Phase 1):**
1. Secure sign-up/sign-in, email verification, TOTP MFA, sessions, profile and preferences.
2. Manual accounts (assets and liabilities), balances via opening balance + transactions + adjustments.
3. Transactions: income, expense (incl. refunds), transfers, splits, categories (2 levels), recurring templates.
4. Monthly budget (planned vs actual, no rollover) and cash-flow overview.
5. Savings goals: emergency, sinking, custom; required contribution and projected date; optional APY.
6. Debt accounts and payoff comparison: minimum-only, snowball, avalanche, custom; saved plan and schedule.
7. Dashboard: snapshot, deterministic next actions (max 3), budget/goal/debt/net-position summaries.
8. CSV export (ZIP) and account/data deletion.
9. Responsive web app, installable PWA (app shell only offline), WCAG 2.2 AA target.
10. Help: glossary, assumptions disclosures, "not financial advice" notice.

**Deliberately deferred (with phase):**
| Deferred | Phase | Reason |
|---|---|---|
| Home-buying planner, family/child planner, scenario comparison, milestone timeline | 2 | Next major phase; specs drafted in FINANCIAL_CALCULATION_SPEC §7–8 |
| Partner/household sharing | 3 | Needs the grant model and its tests first |
| CSV import, recurring suggestions, reminders/notifications | 4 | Import abuse and dedupe need their own design |
| Live bank linking / aggregation | 4 (evaluate) | Separate threat model, vendor and legal review |
| AI explanations / Q&A | 5 | Only over verified engine outputs |
| Native iOS/Android apps | 5 (evaluate) | Only if user need is proven |
| Multi-currency | Backlog | Not an MVP assumption |
| Budget rollover / envelopes | Backlog | Keep MVP budgeting simple |
| Offline editing | Backlog | Conflict handling and device-data security |

**Never (without a separate product and regulatory review):** payment initiation or money movement, credit scoring/bureau access, bill negotiation, investment recommendations, advisor/coach tooling, selling or sharing user data.

---

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-01 | Email verification is required before any financial record can be created. |
| FR-02 | All money is entered as positive amounts with a chosen type; stored as integer cents; > 2 decimals rejected on client and server. |
| FR-03 | Account balance = sum of its transactions (opening balance and adjustments included). "Update balance" creates an adjustment for the difference. |
| FR-04 | Transfers are two linked legs in two of the user's accounts; excluded from income, expense and budgets. Credit-card payments and loan principal payments are transfers. |
| FR-05 | Split transactions must sum exactly to the parent amount. |
| FR-06 | Budgets are per calendar month in the user's time zone; no rollover in MVP. |
| FR-07 | Debt payoff follows FINANCIAL_CALCULATION_SPEC §4 exactly, including tie-breaks, same-month cascade, failure states and the 600-month cap. |
| FR-08 | Savings projections follow FINANCIAL_CALCULATION_SPEC §5 (ceiling rounding for required contributions; APY and APR as separate inputs). |
| FR-09 | Every projection is labelled *Estimate* and exposes its assumptions; actuals show "as of" dates. |
| FR-10 | Next actions follow the ordered deterministic rules in INFORMATION_ARCHITECTURE §3; dismiss/snooze 7 days. |
| FR-11 | Single-record deletes are soft with a 10-second undo; purge after 30 days. |
| FR-12 | Export produces the CSV bundle in DATA_MODEL §5 with injection escaping; requires recent re-auth. |
| FR-13 | Account deletion requires re-auth (and MFA if enrolled) and typed confirmation; removes all user rows and the auth user. |
| FR-14 | No numeric financial output is produced or altered by an LLM. |
| FR-15 | No page shows demo or placeholder figures mixed with a user's real data. |

## 6. Non-functional requirements

| Area | Requirement |
|---|---|
| Security | Every table RLS-protected with allow + deny tests; no client-supplied owner/role trusted; secret key server-only; THREAT_MODEL mitigations T-01…T-21 implemented and tested. |
| Privacy | Data minimization (no DOB, address, SSN, employer, bank credentials); no third-party scripts or analytics on authenticated pages; logs contain no financial values. |
| Correctness | Domain branch coverage ≥ 95%; ≥ 3 externally verified fixtures per payoff strategy; property tests pass at 50k runs before release. |
| Accessibility | WCAG 2.2 AA target; zero serious/critical axe violations; full keyboard path; charts have table alternatives. |
| Performance | Throttled mobile: LCP < 2.5 s, INP < 200 ms, CLS < 0.1; payoff engine 20 debts × 600 months < 50 ms; dashboard server p95 < 500 ms with 10k transactions. (Targets are assumptions to revisit with real usage.) |
| Responsiveness | Works at 320–1440 px; installable PWA. |
| Reliability | Production (when approved) on a plan with daily backups; tested restore before real users. |
| Maintainability | One repo; migrations in version control; docs updated with each feature. |
| Tone | Plain, non-judgmental language; no shame wording or colour-only status. |

---

## 7. MVP acceptance criteria (release gate)

The MVP is releasable to a private beta only when **all** pass with recorded evidence:

1. **Auth:** sign up → verify → sign in → MFA enrol → sign out everywhere passes E2E; anon cannot reach any app route or table.
2. **First value:** a new user reaches a dashboard showing a planned surplus/shortfall in ≤ 6 interactions after verification (E2E-asserted).
3. **Ledger:** income, expense, refund, split, transfer and adjustment cases produce correct balances and monthly totals per fixtures; transfers excluded from cash flow.
4. **Budget:** planned vs actual and "left to budget" match fixtures, including month boundaries in America/New_York.
5. **Goals:** required contribution and projected date match fixtures F-06…F-09 and edge cases (already met, past date, unreachable).
6. **Debt:** all four strategies match ≥ 3 externally verified fixtures each; F-01…F-05 pass; failure states render the specified messages; assumptions visible.
7. **Dashboard:** every figure traces to a `packages/finance` function (no UI math); next-action rule tests pass; empty/loading/error states pass E2E + axe.
8. **Isolation:** full RLS matrix and IDOR tests pass for every table and action; catalog meta-tests pass; no secret-key prefix in client bundle.
9. **Export:** bundle contains all and only the user's rows; round-trip cents equal; injection payloads escaped.
10. **Deletion:** after deletion, zero rows for the user in every owner table, auth user removed, sign-in fails.
11. **Accessibility & responsive:** axe clean at 360/768/1280 px; keyboard-only run of J1–J3 passes.
12. **Docs:** PROJECT_STATUS, TECHNICAL_DECISIONS and this PRD reflect what shipped, with known limitations stated.

---

## 8. Success measures (to instrument with aggregate, privacy-preserving counts)
Activation (reached first useful dashboard), setup completion (income + ≥ 3 expenses, or ≥ 1 debt plan, or ≥ 1 goal), week-2 return, debt plan saved, goal with target date, export/deletion success rate, user-reported clarity (short in-app survey, opt-in). **No targets are set until a baseline exists.**

## 9. Validation plan for the assumptions
Owner decision 2026-12-11: scope approved (D-1), US-only first (D-4), interviews skipped for now (D-5) — to be re-raised before beta (M8).

1. Before beta (originally before M3): 5–8 interviews across H1–H3 (owner recruits; no real financial records collected — participants describe, never share statements).
2. Clickable prototype of onboarding, dashboard and payoff planner tested with the same participants.
3. Update §2 and the roadmap with findings; mark each hypothesis confirmed, revised or rejected.
