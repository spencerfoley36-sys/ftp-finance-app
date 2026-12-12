# Technical Decisions Log

Format: **ID / Date / Status / Decision / Context / Consequences / Revisit trigger**. Statuses: Proposed · Accepted · Superseded · Rejected. Do not silently change an Accepted decision — write the alternative, evidence, migration cost and impact first.

Versions below were verified on 2026-12-10 (see TECHNICAL_ARCHITECTURE §2 for links). Re-verify before installing.

---

### TD-001 — Responsive web app / PWA first
- **2026-12-10 · Accepted.** One Next.js web app, installable as a PWA; no native apps in MVP.
- **Context:** one surface is easier to validate, secure and maintain. Repository was empty apart from the agent kit.
- **Revisit:** validated user demand or a platform capability (e.g. background notifications) that the web can't meet.

### TD-002 — TypeScript everywhere, pure finance domain package
- **2026-12-10 · Accepted.** `packages/finance` is pure TS (no I/O), used by server code; UI only formats.
- **Revisit:** a measured need for another language or service.

### TD-003 — PostgreSQL (Supabase, Postgres 17)
- **2026-12-10 · Accepted.** Relational model with versioned SQL migrations.
- **Revisit:** scale or features Postgres can't meet.

### TD-004 — Database-enforced authorization (RLS) with explicit GRANTs
- **2026-12-10 · Accepted.** RLS on every exposed table; policies via `private.can_access()`; explicit GRANTs to `authenticated` only (Supabase no longer auto-exposes new `public` tables since 2026-10-30); `WITH CHECK` on all writes; allow + deny pgTAP tests; CI catalog meta-tests.
- **Revisit:** backend change — equivalent enforcement and tests remain mandatory.

### TD-005 — No account aggregation in MVP
- **Accepted (kit, reaffirmed 2026-12-10).** Manual entry first; CSV import Phase 4; aggregation only after separate threat model, vendor and legal review.

### TD-006 — Next.js 16 App Router on Node 26 LTS
- **2026-12-10 · Accepted.** Next.js 16.5.x, React 19.3.x, Node 26 (Active LTS, EOL 2029-04-30). Use `proxy.ts` (Next 16's middleware name).
- **Context:** server components/actions keep data server-side; Data Access Layer pattern per Next.js data-security guide.
- **Revisit:** Next.js LTS policy change or a framework security posture concern.

### TD-007 — Supabase Auth with `@supabase/ssr`, new API keys
- **2026-12-10 · Accepted.** Email+password, required email confirmation, TOTP MFA, AAL2 step-up for sensitive actions. Use `sb_publishable_…`/`sb_secret_…` keys (legacy keys deprecated early 2027). Authorize with `getClaims()`/`getUser()`, never `getSession()`.
- **Alternatives rejected:** Clerk (MFA/passkeys paid tier), Better Auth + Neon (more integration work for RLS), custom auth (never).
- **Revisit:** Supabase Auth limitations found in M1, or passkeys reaching GA (TD-012).

### TD-008 — Data access via supabase-js with the user's JWT; no ORM in the request path
- **2026-12-10 · Accepted.** Server-only DAL uses `createServerClient` per request so every query runs under RLS. Types from `supabase gen types`.
- **Context:** Drizzle/Prisma over a direct connection bypass RLS unless role and JWT claims are set per transaction; Drizzle 1.0 is still RC (npm latest 0.45.x).
- **Revisit:** Drizzle 1.0 GA with first-class Supabase RLS support, and a concrete need (complex queries) that PostgREST can't serve — then use it only with the role/claims transaction wrapper and keep the RLS test suite.

### TD-009 — Money: bigint cents + decimal.js for rates
- **2026-12-10 · Accepted.** `BIGINT` cents in DB; branded `Money { cents: bigint }` in TS; `decimal.js` (precision 34, local clone) for rates/compounding. HALF_UP for interest and payments, CEILING for required contributions, largest-remainder for allocation. Lint rule bans `number` money arithmetic and `parseFloat` in the domain.
- **Alternatives:** big.js (no fractional `pow` → can't convert APY), dinero.js v2 (stable now, but not a rate engine; may be adopted later as the money object if it reduces code).
- **Revisit:** multi-currency (Backlog).

### TD-010 — Plain dates and anchored month arithmetic
- **2026-12-10 · Accepted.** `DATE` columns; Temporal polyfill `PlainDate`; profile IANA time zone (default America/New_York); `anchor + k months` clamped to month end; `new Date('YYYY-MM-DD')` banned by lint.

### TD-011 — Debt engine conventions (MVP)
- **2026-12-10 · Accepted.** Monthly interest = APR/12 on opening balance; end-of-period payment; fixed minimums; order locked at start with documented tie-breaks; same-month cascade; 600-month cap; explicit failure states. Limitations shown to users.
- **Revisit:** Phase 2 — daily-rate engine and percentage-of-balance minimums for credit cards.

### TD-012 — Passkeys deferred until Supabase support is GA
- **2026-12-10 · Accepted.** Supabase passkeys are beta/experimental (announced 2026-05-28). TOTP is the MVP second factor. No custom WebAuthn.
- **Revisit:** Supabase passkeys GA.

### TD-013 — Balances derived from transactions; "Update balance" = adjustment
- **2026-12-10 · Accepted.** Reconciles UX's "balance snapshot" mental model (users update balances) with a single ledger (balances are always a sum). Adjustments are excluded from cash flow.
- **Revisit:** CSV import (Phase 4) reconciliation needs.

### TD-014 — Budget rollover off; offline is read-only app shell
- **2026-12-10 · Accepted.** No category carry-forward in MVP. Service worker caches only the app shell/static assets, never financial responses (security + simplicity).
- **Revisit:** user feedback after beta.

### TD-015 — Monthly framework security patching
- **2026-12-10 · Accepted.** Next.js runs a monthly security release program (next one 2026-12-15). Dependabot + a standing monthly upgrade task; security releases applied within 7 days.

### TD-016 — Hosting: Vercel + Supabase; nothing provisioned without approval
- **2026-12-10 · Proposed (needs owner decision D-3).** Local Supabase (Docker) for development now. Hosted preview/production only after owner approval. Commercial use requires Vercel Pro (Hobby is non-commercial); real users require Supabase Pro (Free pauses after 1 week idle and has no backups).
- **Revisit:** owner decision; cost review at beta.

### TD-017 — Monorepo with npm workspaces
- **2026-12-10 · Accepted.** `apps/web`, `packages/finance`, `supabase/`. npm workspaces (ships with Node; no extra tool).
- **Revisit:** build times or package count justify Turborepo/pnpm.

### TD-018 — No ORM-generated or AI-generated numbers; no analytics SDKs in MVP
- **2026-12-10 · Accepted.** All financial outputs from `packages/finance`. No third-party analytics or tag managers; aggregate activation counts via internal SQL only.

### TD-019 — Owner match by composite foreign keys; deferred integrity checks
- **2026-12-11 · Accepted.** Parent tables carry `unique (id, owner_user_id)`; children reference `(parent_id, owner_user_id)`, so a row can never point at another user's record. Split sums, category group and transfer pairs are deferred constraint triggers checked at commit; multi-row writes go through RPCs in one transaction. `private.can_access(resource_type, owner_user_id, level)` takes the row owner (no per-row lookup).
- **Revisit:** Phase 3 sharing, when `can_access` must consult `resource_grants`.

### TD-020 — Database tests run in GitHub Actions
- **2026-12-11 · Accepted.** Docker is unavailable on the owner's PC (B-1). CI starts Supabase (db, auth, API only), runs `db lint`, pgTAP (`supabase test db`) and `db reset` on every push. Failures are surfaced as annotations.

### TD-021 — HttpOnly auth cookies; no browser Supabase client
- **2026-12-12 · Accepted.** Resolves Q-S2. All Supabase calls run on the server, so `@supabase/ssr` cookies are set HttpOnly, SameSite=Lax, Secure in production (`lib/supabase/cookie-options.ts`). Page scripts cannot read or exfiltrate the session. Supabase config (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_ORIGIN`) is server-only (no `NEXT_PUBLIC_`).
- **Revisit:** if a feature needs Supabase Realtime or direct browser queries.

### TD-022 — proxy.ts confirms the session with getUser() on every page request
- **2026-12-12 · Accepted.** `getClaims()` only checks the JWT signature, so a session ended by "sign out on all devices" or a password reset would keep working until the access token expires (up to 1 hour). `getUser()` asks Supabase Auth, which rejects ended sessions. Cost: one Auth request per page view. Pages still call `getClaims()` (cheap, after the proxy check). Proven by e2e: a second browser is signed out on its next request.
- **Residual risk:** a stolen access token can still call the Data API directly until it expires; mitigated by HttpOnly cookies (TD-021) and RLS. Consider `jwt_expiry` 900 s before beta.
- **Revisit:** if Auth latency on page views is noticeable on the hosted plan (M8).

### TD-023 — Email links verified on a button press (token_hash flow)
- **2026-12-12 · Accepted.** Confirmation and recovery emails link to `/auth/confirm?token_hash=…&type=…`; `verifyOtp` runs only when the person presses the button (a POST server action). Mail-system link scanners can't consume the one-time token, no state changes on GET (T-09), and the link works on a different device from sign-up (unlike the PKCE code exchange). `/reset-password` accepts only a session whose `amr` shows an email-link method in the last 30 minutes.
- **Templates:** `supabase/templates/*.html`; hosted project must use the same templates and list `<APP_ORIGIN>/auth/confirm` in redirect URLs (M8 checklist).

---

## Rejected / not now
| Option | Why not now |
|---|---|
| Native iOS/Android | TD-001 |
| Microservices / separate API server | One deployable is enough; RLS gives a reusable boundary |
| Prisma / Drizzle in request path | TD-008 |
| Clerk, Auth0 | Paid tiers for MFA/passkeys; Supabase Auth integrates with RLS |
| Offline-first sync (e.g. local DB) | Device data-at-rest risk and conflict complexity |
