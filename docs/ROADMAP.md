# Product Roadmap

**Last updated:** 2026-12-10 (Phase 0 foundation docs written). Phases are sequential; each milestone is completed, tested and reviewed before the next starts. Do not start a later phase because it sounds exciting.

---

## Phase 0 — Discovery and foundation (current)

**Done (2026-12-10):** PRODUCT_REQUIREMENTS, INFORMATION_ARCHITECTURE, TECHNICAL_ARCHITECTURE, DATA_MODEL, FINANCIAL_CALCULATION_SPEC, THREAT_MODEL, TECHNICAL_DECISIONS, PROJECT_STATUS.

**Must be designed before code begins (remaining Phase 0):**
1. Owner sign-off on PRD scope and the decisions in PROJECT_STATUS.
2. Dev toolchain on the build machine: Node 26 LTS, Git, Docker Desktop (for local Supabase), a private Git repository.
3. External verification of fixtures F-01, F-02, F-04, F-07 (spreadsheet) by someone other than the engine author.
4. Lo-fi wireframes for onboarding, dashboard and payoff planner (can run in parallel with M0–M1).
5. ~~5–8 user interviews before M3~~ — skipped for now by the owner (2026-12-11). Re-raise before M8.

**Exit criteria:** signed-off PRD; accepted decisions; data model; calculation spec; threat model; wireframes; prioritized backlog.

---

## Phase 1 — Trustworthy personal finance MVP

Milestones in order. Each has a definition of done (DoD) proven by **automated tests**.

| M | Milestone | Depends on | Scope | DoD / tests |
|---|---|---|---|---|
| **M0** | Foundation & CI | Phase 0 toolchain | Monorepo, Next.js shell, `packages/finance` skeleton with `Money` type and parser, local Supabase, first migration (`profiles` + `audit_events`, RLS, `private.can_access`), CI with all gates wired, lint rules (no float money, no `new Date('YYYY-MM-DD')`, no `dangerouslySetInnerHTML`) | CI green on empty app; migrations apply from zero; RLS meta-test live and failing on a deliberately unprotected test table; money parser unit + property tests |
| **M1** | Auth & profile | M0 | Sign up/verify/sign in/out, password reset, TOTP MFA, sessions + sign out everywhere, profile/preferences, security headers/CSP | E2E auth journeys; anon denied on every route/table; `getSession` not used for authz (lint/grep); headers asserted |
| **M2** | Accounts & transactions | M1 | Accounts (asset/liability), opening balance, transactions (income/expense/refund/transfer/adjustment), splits, categories, "Update balance" | Ledger fixtures; transfer and split constraints; full RLS matrix rows + IDOR tests for every table/action; server rejects invalid input |
| **M3** | Budget & cash flow | M2 | Monthly budget, planned vs actual, left to budget, cash-flow view, recurring templates | Budget fixtures incl. month boundary in America/New_York (F-12); over/empty/negative states E2E + axe |
| **M4** | Savings goals | M2 | Emergency/sinking/custom goals, linked accounts or manual contributions, required contribution, projected date | Fixtures F-06…F-09 + edge cases; properties |
| **M5** | Debt payoff | M2 | Debt terms, payoff planner (4 strategies), saved plan, schedule, failure states | ≥ 3 externally verified fixtures per strategy; F-01…F-05; property tests; tie-break test; assumptions visible |
| **M6** | Dashboard & next actions | M3–M5 | Snapshot, next-action rules, summaries, onboarding flow | Rule unit tests; every figure traces to the engine; first-value E2E (≤ 6 interactions) |
| **M7** | Export & deletion | M2–M5 | CSV ZIP export, account deletion job, purge job | All-and-only-own rows; round-trip cents; injection escaping; zero rows after deletion |
| **M8** | Beta readiness | M0–M7 + owner D-3 | PWA manifest/app shell, a11y/perf pass, error tracker with scrubbing, privacy notice & terms drafts (for legal review), hosted preview env | All PRD §7 acceptance criteria; release gates; GO/NO-GO record |

**Smallest useful first vertical slice:** **M2a — "Add an account and see its balance."** Sign-in (M1) → add one asset account with an opening balance → add an expense and a transfer → account list shows the correct derived balance and this month's spending excludes the transfer. It exercises the whole stack: migration + RLS + allow/deny tests, Zod at the boundary, the bigint money parser, the domain ledger function, server action, UI, E2E, axe.

**Explicitly out of scope:** live bank connections, credit bureau access, payment initiation, partner sharing, AI coaching, bill negotiation, investment recommendations, native apps.

**Phase 1 exit criteria:** PRD §7 acceptance criteria pass with evidence; owner approves a private beta.

---

## Phase 2 — Life-event planning
Home-purchase planner, family/child planner, scenario comparison (best/base/conservative), milestone timeline, daily-rate credit-card engine and percentage-of-balance minimums. Specs: FINANCIAL_CALCULATION_SPEC §7–8. **Exit:** externally verified mortgage/PMI/cash-to-close fixtures; assumptions and sources visible for every benchmark.

## Phase 3 — Household and partner collaboration
Households, invitations (grant nothing on acceptance), `resource_grants` with summary/view/contribute/manage levels, permission preview, revocation, audit history, coercion-safe "leave and revoke all". **Exit:** grant/revocation test suite in THREAT_MODEL §6 passes, including cache and stale-session cases.

## Phase 4 — Optional automation and connected data
CSV import (preview, mapping, dedupe, rollback), recurring suggestions, reminders. Aggregation provider only after its own threat model, vendor review and legal review. **Exit:** consent, token handling, disconnect/delete flows tested.

## Phase 5 — Guided intelligence and scale
AI explanations grounded in engine outputs (never computing numbers), natural-language questions over authorized data, billing if validated, native apps only if justified. **Exit:** AI answers cite the exact data and time range; numbers come only from the engine.

---

## Risks and decisions needing owner input
See PROJECT_STATUS.md → "Decisions needed from the owner" (D-1…D-5).

## Deferred backlog (with reason)
Budget rollover/envelopes (simplicity) · multi-currency (not an MVP assumption) · offline editing (device data risk) · restore-from-trash UI (30-day purge exists) · weekly/biweekly recurring cadences (monthly covers MVP) · passkeys (await Supabase GA).
