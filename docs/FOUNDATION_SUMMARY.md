# Phase 0 Foundation — Session Summary (2026-12-10)

## 1. Product direction
A calm, private-by-default financial command center: it shows where your money stands this month, what needs attention and the next useful step, then connects budget, savings goals and debt payoff with transparent, deterministic projections. Manual-first (no bank linking), educational, not advice. Life planning (home, family) is the next phase; private partner collaboration follows. All user groups are hypotheses until 5–8 interviews and a prototype test validate them (PRD §2, §9).

## 2. MVP scope and what is deferred
**In:** secure sign-in with email verification + TOTP MFA; manual asset/liability accounts; transactions (income, expense, refund, transfer, split, balance adjustment); monthly budget and cash flow; savings goals (emergency, sinking, custom); debt payoff comparison (minimum-only, snowball, avalanche, custom); dashboard with up to 3 deterministic next actions; CSV export; account deletion; responsive installable PWA (offline = read-only app shell).
**Deferred:** home and family planners + scenarios (Phase 2), partner sharing (Phase 3), CSV import and any bank aggregation (Phase 4), AI explanations and native apps (Phase 5), rollover budgets, multi-currency, offline editing. **Never** without separate review: payments, credit scoring, bill negotiation, investment advice.

## 3. Stack and architecture (verified 2026-12-10)
One TypeScript monorepo: Next.js 16.5 App Router on Node 26 LTS, React 19.3; a pure `packages/finance` engine (bigint cents + decimal.js); Supabase Postgres 17 + Auth with RLS on every table; all data access server-side with the user's JWT so the database enforces privacy; Vitest + fast-check, pgTAP, Playwright + axe; Vercel hosting later.
**Why:** one deployable and one database is the smallest correct system; authorization lives in Postgres so future apps/APIs inherit it; the finance engine is portable and fixture-tested.
Docs: https://nextjs.org/docs/app/guides/data-security · https://nextjs.org/docs/app/guides/progressive-web-apps · https://supabase.com/docs/guides/auth/server-side/nextjs · https://supabase.com/docs/guides/database/postgres/row-level-security · https://supabase.com/docs/guides/api/api-keys · https://nodejs.org/en/about/previous-releases · https://csrc.nist.gov/pubs/sp/800/63/b/4/final
**Watch:** Next.js security release due 2026-12-15 (install after it); Supabase passkeys still beta; Supabase Free has no backups and pauses; Vercel Hobby is non-commercial.

## 4. Most important risks
**Financial correctness:** floats leaking into money; transfers or card payments double-counted; liability sign errors; time-zone date shifts moving transactions between months; payoff loops when payments don't cover interest; users comparing our APR/12 monthly model to card statements that use daily interest; fixtures checked only by their own author.
**Privacy:** a missing RLS policy or `WITH CHECK` (cross-user leakage/IDOR); the secret key reaching the browser; amounts leaking into logs or error trackers; export used to exfiltrate; incomplete deletion and backups; in Phase 3, partner permission mistakes, stale revocation and coercive partners.

## 5. Files created or changed
Created: `docs/PRODUCT_REQUIREMENTS.md`, `docs/INFORMATION_ARCHITECTURE.md`, `docs/TECHNICAL_ARCHITECTURE.md`, `docs/DATA_MODEL.md`, `docs/FINANCIAL_CALCULATION_SPEC.md`, `docs/THREAT_MODEL.md`, `docs/FOUNDATION_SUMMARY.md`.
Rewritten: `docs/TECHNICAL_DECISIONS.md`, `docs/ROADMAP.md`, `docs/PROJECT_STATUS.md`.
Installed from the kit ZIP into the project root (ZIP kept): `CLAUDE.md`, `README.md`, `MASTER_BUILD_PROMPT.md`, `.claude/agents/*`, `.claude/rules/*`, `.claude/skills/*`, `docs/PRODUCT_VISION.md`, `docs/FINANCIAL_DOMAIN.md`, `docs/SECURITY_BASELINE.md`, `scripts/verify-agent-kit.sh`.

## 6. Next three build tasks
1. Install Node 26 LTS, Git and Docker Desktop; `git init`; private GitHub repo; first commit.
2. **M0 Foundation & CI:** workspaces, Next.js shell, `Money` type + parser with tests, local Supabase, first migration with RLS + catalog meta-tests, all CI gates.
3. **M1 Auth & profile**, then the first vertical slice **M2a: add an account and see its correct derived balance** (transfers excluded from spending), with allow/deny tests.

## 7. Decisions that need you (one yes/no each, recommendation = yes)
- D-1 Approve the MVP scope and deferrals as written.
- D-2 Let Claude install Node 26 LTS, Git and Docker Desktop on this PC; you create a private GitHub repo (needs your login).
- D-4 Launch US-only first.
- D-5 Run 5–8 short interviews before the budget milestone (you recruit; Claude writes the script).
- D-3 (not until beta) Hosting spend: Supabase Pro ~$25/mo + Vercel Pro. Stay local and free until then.
