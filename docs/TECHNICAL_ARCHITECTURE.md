# Technical Architecture

**Status:** v1, accepted for Phase 1 (see TECHNICAL_DECISIONS TD-001…TD-016). Owner: Finance Product Architect.
**Last updated:** 2026-12-10. Versions verified against official docs / npm registry on this date — re-check before installing.

---

## 1. Summary

A **single TypeScript monorepo** with one Next.js web app (responsive, installable PWA) and one pure finance-domain package. **Supabase** provides Postgres 17 and Auth. All user data is read and written **server-side with the signed-in user's JWT**, so Postgres **Row Level Security** is the authoritative access control. No microservices, no separate API server, no ORM in the request path.

```
Browser (React UI, no secrets, no financial cache)
   │  HTTPS — server actions (POST, Origin-checked) / RSC page loads
   ▼
Next.js 16 on Vercel (Node 26 runtime)
   ├─ proxy.ts ............ refresh session (getClaims), security headers
   ├─ app/ ................. pages (RSC), forms, server actions
   ├─ server/dal/ .......... "server-only" Data Access Layer: Zod validation,
   │                         user-JWT Supabase client, DTO shaping
   ├─ packages/finance ..... pure deterministic money engine (no I/O)
   └─ server/admin/ ........ secret-key client, account-deletion job ONLY
   │  PostgREST + user JWT              │ secret key (BYPASSRLS), server-only
   ▼                                    ▼
Supabase: Postgres 17 (RLS on every table, explicit GRANTs) + Auth (email/password, TOTP MFA)
```

## 2. Stack (verified 2026-12-10)

| Layer | Choice | Version | Why | Docs |
|---|---|---|---|---|
| Runtime | Node.js Active LTS | 26.x (EOL 2029-04-30) | Longest support window; Vercel default | https://nodejs.org/en/about/previous-releases |
| Language | TypeScript (strict) | 5.x/latest | Shared types UI ↔ server ↔ domain | — |
| Web framework | Next.js App Router | 16.5.x (**apply the 2026-12-15 security release**) | Server components + server actions keep data and secrets on the server; first-class PWA manifest; one deployable | https://nextjs.org/docs/app · https://nextjs.org/docs/app/guides/data-security · https://nextjs.org/docs/app/guides/progressive-web-apps |
| UI library | React | 19.3.x | Required by Next 16 | https://react.dev |
| Components | Accessible headless primitives (Radix-based shadcn/ui) + Tailwind CSS | latest at install | Accessible by default, code we own, consistent tokens | https://ui.shadcn.com |
| Validation | Zod | 4.x | Schema at every trust boundary | https://zod.dev |
| Money math | `decimal.js` (rates) + native `bigint` (cents) | 10.6.x | Non-integer `pow` for APY; configurable rounding; no deps | https://mikemcl.github.io/decimal.js/ |
| Dates | `Temporal` polyfill (`temporal-polyfill`) on plain dates | latest | Plain-date semantics, no UTC drift | https://tc39.es/proposal-temporal/docs/ |
| Database | Supabase Postgres | 17 | Relational ownership model; RLS; managed backups (Pro) | https://supabase.com/docs/guides/database/postgres/row-level-security |
| Auth | Supabase Auth via `@supabase/ssr` | supabase-js 2.120.x, ssr 0.12.x | Email verification, TOTP MFA on all plans, rate limits; no custom password code | https://supabase.com/docs/guides/auth/server-side/nextjs · https://supabase.com/docs/guides/auth/auth-mfa |
| API keys | New `sb_publishable_…` / `sb_secret_…` keys | — | Legacy anon/service_role keys deprecated early 2027 | https://supabase.com/docs/guides/api/api-keys |
| Migrations | Supabase CLI SQL migrations + `supabase gen types` | CLI 3.6.x | Plain SQL keeps RLS/policies explicit and reviewable | https://supabase.com/docs/guides/local-development |
| Unit/property tests | Vitest + fast-check | 5.1.x / 4.11.x | Fast, TS-native; property tests for money invariants | https://vitest.dev · https://fast-check.dev |
| DB/RLS tests | pgTAP via `supabase test db` | — | Tests policies inside Postgres | https://supabase.com/docs/guides/local-development/testing/overview |
| E2E + a11y | Playwright + @axe-core/playwright | 1.66.x / 4.14.x | Multi-browser, mobile viewports, axe scans | https://playwright.dev |
| Hosting | Vercel (Pro for anything commercial) | — | Native Next.js host; Hobby is non-commercial only | https://vercel.com/legal/terms · https://vercel.com/docs/plans/hobby |
| CI | GitHub Actions | — | Runs all gates on every PR | — |

**Rejected for MVP (recorded in TECHNICAL_DECISIONS):** Drizzle/Prisma in the request path (direct connections bypass RLS unless role/claims are set per transaction; Drizzle 1.0 is still RC), Clerk (MFA/passkeys need a paid plan), Neon + Better Auth (viable, but we would build the RLS/JWT integration ourselves), dinero.js (fine money object, but not a rate/compounding engine), native apps.

## 3. Repository layout

```
/                          npm workspaces
├─ apps/web/               Next.js app
│  ├─ app/                 routes: (auth), (app)/home, money, accounts, goals, debt, settings
│  ├─ app/manifest.ts      PWA manifest
│  ├─ proxy.ts             session refresh + headers (Next 16 name for middleware)
│  ├─ server/dal/          server-only data access (one module per aggregate)
│  ├─ server/actions/      server actions (thin: auth → validate → DAL → DTO)
│  ├─ server/admin/        secret-key client (deletion job only), import guarded by 'server-only'
│  ├─ components/          UI (no financial math)
│  └─ e2e/                 Playwright specs
├─ packages/finance/       pure domain engine: money, dates, budget, debt, savings, networth, next-actions
│  ├─ src/
│  ├─ fixtures/            JSON reference fixtures (provenance-checked)
│  └─ test/                unit + property + golden tests
├─ supabase/
│  ├─ migrations/          SQL (tables, GRANTs, RLS, policies, triggers)
│  ├─ tests/               pgTAP: RLS matrix + catalog meta-tests
│  └─ seed.sql             synthetic data (refuses to run against non-local URLs)
├─ docs/                   project truth (this folder)
└─ .github/workflows/      CI gates
```

## 4. Data flow and trust boundaries

1. **Read:** RSC page → `server/dal/*` → `createServerClient` with the request's cookies → PostgREST query as `authenticated` → **RLS filters rows** → DAL maps rows to minimal DTOs (cents serialized as strings) → `packages/finance` computes derived figures → UI formats.
2. **Write:** form → server action → `getClaims()` (verified identity) → Zod parse (cents parsed from strings, IDs as UUID) → DAL insert/update **without** any client-supplied owner/role field (`owner_user_id` defaults to `auth.uid()` in the DB) → RLS `WITH CHECK` → result DTO.
3. **Derived numbers** (budgets, payoff, projections, net worth, next actions) are computed on the server from stored rows by `packages/finance`. Client-supplied totals are never trusted (THREAT_MODEL T-21).
4. **Privileged path:** only `server/admin/deleteAccount` uses the secret key, after re-authentication; it is invoked by one server action and never by a query that renders user data.
5. **Direct-to-Supabase browser path:** not used by the app. Tables are granted to `authenticated` only (new Supabase default requires explicit GRANTs), so this path sees exactly what RLS allows — which the pgTAP suite proves.

Boundaries and threats are enumerated in THREAT_MODEL.md §2–§3.

## 5. Authentication and sessions
- Email + password, **email confirmation required** (verify the hosted "Confirm email" setting is on — not assumed). Password min length 15 (NIST SP 800-63B-4 guidance), max ≥ 64, no composition rules; breached-password check if the plan provides it.
- TOTP MFA offered after first value; **AAL2 step-up** for export, deletion, email/MFA changes when enrolled.
- Passkeys: Supabase support is **beta/experimental** (announced 2026-05-28); adopt after it is GA (TD-012).
- `proxy.ts` refreshes sessions with `getClaims()`. Authorization decisions use `getClaims()`/`getUser()`, never `getSession()`.
- Finance routes are dynamic (`no-store`); responses that set cookies are never CDN-cached.

## 6. Security headers and platform hardening
Nonce-based CSP, `frame-ancestors 'none'`, HSTS, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`, `Permissions-Policy` minimal. `experimental.serverActions.allowedOrigins` left at default (same origin) unless a proxy requires an entry. No third-party scripts on authenticated pages; self-hosted fonts. pg_graphql stays disabled. GitHub Actions pinned by SHA; Dependabot; gitleaks.

## 7. Testing approach
Full strategy from qa-release-engineer; gates are mandatory.

| Layer | Share | Content |
|---|---|---|
| Domain unit + property (Vitest, fast-check) | ~60% | Money parsing/rounding, budget, debt engine, savings, net worth, next-action rules, CSV serialization |
| Reference fixtures / golden schedules | ~5% | JSON fixtures: `id, description, specVersion, conventions, inputs, expected (cents), provenance, verifiedBy, verifiedAt, toleranceCents (default 0)`. CI fails if `verifiedBy` is empty or equals the PR author. Golden-file updates need a second reviewer. |
| DB (pgTAP) | ~15% | RLS matrix (anon, user A, user B × every table × select/insert/update/delete/re-parent) + catalog meta-tests: RLS enabled on every exposed table, a policy for every command, no `true` predicates, views `security_invoker`, SECURITY DEFINER allowlist, `rls-matrix.json` table set = actual table set, no excess `anon` grants |
| Integration | ~12% | Server actions against local Supabase: validation, IDOR (B with A's IDs), expired session, export contents, deletion completeness |
| E2E (Playwright + axe) | ~8% | Core journeys + denied paths at 360/768/1280 px; zero serious/critical axe violations |

**Per-PR gates (block merge):** typecheck; lint (incl. no-float-money and no-`dangerouslySetInnerHTML` rules); unit + property (fixed seed + logged random seed, 1k runs); fixture provenance check; domain branch coverage ≥ 95%; migrations apply from scratch; pgTAP + meta-tests; integration; Playwright smoke (Chromium desktop + mobile) with axe; gitleaks; `npm audit` no high/critical; secret-key-prefix scan of the client bundle; build.

**Release gates (add):** E2E on Chromium/WebKit/Firefox; property tests at 50k runs; migration rehearsal on staging with written roll-forward plan; backup-restore drill; Lighthouse budgets (LCP < 2.5 s, INP < 200 ms, CLS < 0.1 on throttled mobile; route JS < 200 KB gz); manual keyboard/screen-reader pass; recorded GO / NO-GO. **Any failed money or isolation test = NO-GO.**

**Synthetic data only:** seeded generator with `@example.test` emails; personas — empty, typical, debt-heavy (10 debts incl. 0% and high APR), edge (negative cash flow, payment below interest, month-end due dates), volume (10k transactions). Two-user pairs in every isolation suite. No production snapshots ever.

## 8. Environments and deployment
| Env | Database | Purpose |
|---|---|---|
| Local | Supabase CLI local stack (Docker) | Development and CI |
| Preview | Separate Supabase project with synthetic data | PR previews; **never** production data |
| Production | Separate Supabase project, US region, Pro plan (backups) | **Not created until the owner approves** (owner decision D-3) |

No deployment, paid plan, or external service is activated without explicit owner approval. Production schema changes only through reviewed migrations.

## 9. Observability
- Structured server logs with an **allowlist** of fields (request id, route, status, latency, error code). Never bodies, amounts, names or emails.
- Error tracking (vendor chosen at M8, e.g. Sentry) with `beforeSend` scrubbing and session replay off.
- No product analytics in MVP; activation metrics computed from the database by an internal query on aggregate counts only.
- `audit_events` table records security-relevant actions (sign-in changes, MFA, export, deletion) without payloads.
- Uptime check on a health route that touches no user data.

## 10. Why this fits a long-lived product
- **One deployable, one database, one domain engine** — the smallest system that is still correct. Easy for a single developer + agents to hold in their head.
- **Authorization lives in the database**, so future surfaces (native app, public API, AI features) inherit the same rules instead of re-implementing them.
- **The finance engine is a pure package** with fixtures: it can move to a worker, a mobile app, or a different backend without rewriting the math.
- **Plain SQL migrations** keep the security model reviewable and portable to any Postgres host if Supabase ever needs replacing (exit path: standard Postgres dump + GoTrue-compatible auth migration).
- Mainstream, well-documented tools with LTS lines; monthly Next.js security patch cadence is planned for (TD-015).

## 11. How it grows without being built now
- **Partner households (Phase 3):** every Restricted table already has `owner_user_id` and every policy calls `private.can_access(resource_type, resource_id, level)`. Phase 3 adds `households`, `household_members`, `resource_grants`, and extends that one function. No personal table gets a `household_id`. Shared records will be explicitly owned by a household with a documented exit rule.
- **CSV import (Phase 4):** transactions already carry `source` (`manual`) and a nullable `external_id` + `import_batch_id`, so imports can dedupe and roll back.
- **Aggregation providers (Phase 4, after a separate threat model + vendor review):** provider tokens go in a non-exposed `private` schema, encrypted (Supabase Vault), used only by server jobs; `accounts.source` gains `linked`; manual entry stays fully supported.
- **AI explanations (Phase 5):** read-only access to engine outputs and their `assumptions[]`; never computes numbers.
- **Native apps:** can reuse `packages/finance` and the same RLS-protected database via Supabase client SDKs.
