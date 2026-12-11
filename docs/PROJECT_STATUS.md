# Project Status

**Status:** M0 foundation complete: finance engines, web shell, database with RLS, CI. Next: M1 sign-in.
**Last updated:** 2026-12-11

## Current state
- The project folder held only the agent-kit ZIP. The kit was extracted into the project root (CLAUDE.md, `.claude/` agents/skills/rules, `docs/`, `scripts/`); the ZIP is kept as the original.
- **Not a Git repository yet.** Node.js, npm, Git and Python are **not installed** on this machine; Docker not checked. Nothing can be built or tested here until the toolchain is installed (Next action 1).
- Specialist discovery run (ux-product-designer, financial-domain-engineer, security-privacy-reviewer, qa-release-engineer) plus a current-docs stack check on 2026-12-10; findings reconciled into the docs below.

## Completed this session (2026-12-10)
| File | Change |
|---|---|
| docs/PRODUCT_REQUIREMENTS.md | New — purpose, hypothesis user groups, stories, MVP scope/non-goals, FR/NFR, acceptance criteria |
| docs/INFORMATION_ARCHITECTURE.md | New — nav, screen map, dashboard hierarchy, next-action rules, journeys, states |
| docs/TECHNICAL_ARCHITECTURE.md | New — stack with verified versions/links, data flow, testing, environments, growth path |
| docs/DATA_MODEL.md | New — entities, ownership, constraints, private vs shared, export, retention/deletion |
| docs/FINANCIAL_CALCULATION_SPEC.md | New — conventions, budget/debt/savings/net worth, Phase 2 planners, 12 reference fixtures |
| docs/THREAT_MODEL.md | New — classification, boundaries, T-01…T-25, auth decisions, tests, legal-review list |
| docs/TECHNICAL_DECISIONS.md | Rewritten — TD-001…TD-018 accepted/proposed |
| docs/ROADMAP.md | Rewritten — Phase 1 milestones M0–M8 with DoD/tests, first vertical slice |
| docs/PROJECT_STATUS.md | This file |
| Project root | Agent kit extracted (CLAUDE.md, README.md, MASTER_BUILD_PROMPT.md, .claude/, docs/ originals, scripts/) |

Unchanged kit docs: PRODUCT_VISION.md, FINANCIAL_DOMAIN.md, SECURITY_BASELINE.md (still valid; the new specs refine them).

## Verification done
- Reference fixtures F-01, F-02, F-03 re-computed with an independent decimal schedule (PowerShell `[decimal]`): 36 months / final $304.18 / interest $951.88; 4 months / final $122.48 / interest $22.48; PMT 304.2194 and 1,896.2041 match. F-07 cross-checked at $394.65. **Not yet externally verified in a spreadsheet by a second person.**
- No tests run (no code, no toolchain).

## Reconciled conflicts
- Balances: UX wanted manual snapshots; domain wanted a ledger → balances are derived from transactions and "Update balance" writes an adjustment (TD-013).
- Payoff horizon: 50 years / 600 / 1,200 months proposed → 600 months.
- Rounding: half-even vs half-up → HALF_UP (spreadsheet-checkable), CEILING for required contributions.
- Data layer: Drizzle considered → supabase-js with user JWT so RLS always applies (TD-008).

## M0 progress (2026-12-11)
- npm workspaces root + `packages/finance` (decimal.js 10.6.0; dev: vitest 5.1.2, fast-check 4.11.0, typescript 7.0.2).
- Built: `Money` type and parser, formatting, largest-remainder `allocate`, HALF_UP/CEILING rounding, level payment and single-loan amortization with failure states.
- **Tests: 47 passed** (`npm test` in packages/finance, run 6 times with random property seeds); `tsc --noEmit` clean. Fixtures F-01, F-02, F-03, F-05, F-10 pass.
- Property tests found a real edge case: a rounded-down level payment can spill into a tiny extra month. Fixed by adjusting the final term payment (spec F-13).
- **Debt payoff engine (M5 domain logic, built early):** `planPayoff` with minimum-only, snowball, avalanche and custom order; same-month cascade; tie-breaks; missing-inputs, negative-amortization and horizon failure states; `grows_before_focus` warnings; baseline comparison. Fixture F-04 passes. **70 tests pass** (run 13 times with fresh random seeds); typecheck clean.
- Property tests confirmed the QA caveat: avalanche can cost 1–2¢ more than snowball when APRs differ by 0.01 point (rounding). Tolerance and UI rule added to spec §4.7.
- GitHub: https://github.com/spencerfoley36-sys/ftp-finance-app (main). **The repo is currently public** (checked 2026-12-11); owner asked to switch it to private.
- **CI live (2026-12-11):** `.github/workflows/ci.yml` runs typecheck, all finance tests, `npm audit --audit-level=high` and a gitleaks secret scan on every push to main and every PR; actions pinned to commit SHAs; Dependabot weekly for npm and actions. First run passed: https://github.com/spencerfoley36-sys/ftp-finance-app/actions/runs/48718503532
- **Web app shell (2026-12-11):** `apps/web` on Next.js 16.5.1 / React 19.3.1 / Tailwind 4.3.5. Navigation per IA §1 (sidebar on desktop; bottom bar of 5 on mobile, Accounts under More), first-use empty states with disabled actions ("Available once sign-in is built"), generic not-found page, PWA manifest, skip link. Security: per-request nonce CSP in `proxy.ts` (pages render dynamically so the nonce applies), HSTS, frame-deny, nosniff, referrer and permissions policy, `Cache-Control: no-store`, no `x-powered-by`. **24 Playwright tests pass** (desktop + Pixel 7): every route renders with no console/CSP errors and no serious axe WCAG 2.2 AA violations, headers, nonce rotation, nav state, skip link, manifest. CI runs build + these tests.
- **Database foundation (2026-12-11):** Supabase CLI 3.6.0 project (`supabase/`, Postgres 17). Config: password minimum 15, email confirmation on, secure password change, TOTP MFA enabled, `auto_expose_new_tables` off. Migration `20261211070000_core_ledger.sql`: profiles, accounts, categories, transactions, transaction_lines, `account_balances` view (security_invoker); `private.can_access()` in every policy; explicit grants to `authenticated` only; composite FKs keep child rows with their owner; deferred checks for split sums, category group and two-leg transfers; sign-up trigger seeds profile + 19 categories. See DATA_MODEL §2.1 for differences from the logical model.
- **DB tests in CI:** 7 catalog meta-tests (RLS on, a policy per table, nothing granted to anon, views are security_invoker, no SECURITY DEFINER in public, pinned search_path, every policy uses can_access) + 35 access/integrity tests (owner allowed; another user and signed-out visitors denied for read, write, delete, cross-account posting, transfer hijack; user deletion cascades). `supabase db lint` and `db reset` also run. All pass: https://github.com/spencerfoley36-sys/ftp-finance-app/actions/runs/48727769290
- Not yet done in M0: lint rules (ESLint) for the web app.

## Owner decisions
| ID | Decision | Status (2026-12-11) |
|---|---|---|
| D-1 | MVP scope and deferrals in PRD §4 | **Approved** as written |
| D-2 | Install Node 26 LTS, Git, Docker Desktop; owner creates private GitHub repo | **Approved.** Node 26.15.0 and Git 2.56.1 installed. Docker blocked: WSL install needs administrator rights on this PC. GitHub repo not created yet. |
| D-4 | US-only launch first | **Approved** |
| D-5 | 5–8 interviews before M3 | **Skipped for now** by owner. M3 is no longer blocked on it; user groups stay labelled as unvalidated hypotheses (risk R-1). Revisit before beta (M8). |
| D-3 | Hosting spend (Supabase Pro + Vercel Pro) | Not needed until M8 |

**Risk R-1:** building budget/onboarding UX without interviews may miss real needs. Mitigation: keep flows simple, re-raise interviews before M8.

**Blocker B-1 (Docker):** local Supabase needs Docker Desktop, which needs WSL, which needs admin rights here. Workaround in use: build the parts of M0 that don't need a local database (finance package, Next.js shell, lint/unit tests) and run database/RLS tests in GitHub Actions, whose Linux runners include Docker. Options for the owner: install WSL + Docker Desktop with admin rights, or check with IT. Note: Docker Desktop needs a paid subscription for larger companies (250+ employees or $10M+ revenue); on a work PC, check that first.

## Open questions (Claude owns)
Q-S1 passkeys GA timing · Q-S2 HttpOnly cookie trade-off (decide in M1) · Q-S3 Data API exposure · rounding tolerance N for the avalanche ≤ snowball property · audit/soft-delete retention windows (pending legal review).

## Next three actions
1. **M1 Auth & profile:** sign-up, email confirmation, sign-in/out, password reset with @supabase/ssr; session refresh in `proxy.ts` using `getClaims()`; Playwright tests for allowed and denied routes.
2. **M2a vertical slice:** add an account and see its derived balance, through an RPC that writes the opening-balance adjustment in one transaction.
3. **Upgrade Next.js** after the 2026-12-15 security release; add ESLint. Note: local DB testing still needs Docker (B-1); CI covers it meanwhile.

## Working notes
Update this file after every substantial task. Keep it factual.
