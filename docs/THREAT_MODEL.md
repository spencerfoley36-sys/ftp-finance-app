# Threat Model

**Status:** Design-time threat model, v1 (no code exists yet). Owner: Finance Product Architect; reviewer: security-privacy-reviewer.
**Last updated:** 2026-12-10
**Scope:** Phase 1 MVP (individual users), with forward design for Phase 3 households and Phase 4 imports/aggregation.

This is an engineering threat model, **not** a compliance opinion. No law is claimed to apply or to be satisfied; items needing qualified review are listed in §8.

Architecture assumed (see TECHNICAL_ARCHITECTURE.md): Next.js web app on Vercel → Supabase (Postgres + Auth) with Row Level Security (RLS). All user data access runs server-side with the **user's** JWT so RLS applies. A secret/service-role key is used only in narrowly scoped server jobs (account deletion).

---

## 1. Data classification

| Class | Examples | Handling |
|---|---|---|
| **Restricted** | Account names, last-4 digits (optional), balances, transactions, income, debts and APRs, goals, budgets, life-event plans, CSV exports/imports, MFA secrets and recovery codes, the secret/service-role key, future aggregator tokens | RLS on every table; never in logs, analytics, URLs, error trackers or client bundles; deleted with the account (backups age out) |
| **Confidential** | Email, display name, auth/session metadata, IP and user agent, audit events, (Phase 3) household membership and sharing grants | Owner-only access; excluded from analytics; redacted in error tracking |
| **Internal** | Telemetry without PII (route, latency, feature flags, no amounts), build metadata | Pseudonymous IDs; short retention |
| **Public** | Marketing and help pages, Supabase project URL, publishable/anon key | Assume an attacker already has it |

The publishable/anon key is public by design. **Security rests on RLS and grants, never on hiding that key.**

---

## 2. Assets, actors and trust boundaries

**Assets:** Restricted data; user sessions; the secret key; integrity of money values; (Phase 3) sharing grants; backups.

**Actors:**
- Legitimate user.
- External attacker (credential stuffing, phishing, XSS, IDOR, scraping).
- Another authenticated user probing IDs.
- *(Phase 3)* Partner/household member — well-meaning, mistaken, **or coercive/abusive**. The abusive partner is treated as a real adversary.
- *(Phase 3)* Ex-partner after revocation.
- Insider with Vercel/Supabase dashboard access.
- Third parties: Vercel, Supabase, email provider, error tracker, npm packages, *(Phase 4)* aggregator.

**Trust boundaries:**
1. Browser ⇄ Next.js server (server actions, route handlers, proxy/middleware).
2. Next.js ⇄ Supabase (PostgREST with user JWT).
3. **Browser ⇄ Supabase directly** — reachable by anyone holding the public key even if the app never uses it.
4. Server jobs using the secret key.
5. Supabase ⇄ backups/logs.
6. App ⇄ email (verification and recovery links).
7. *(Phase 4)* App ⇄ aggregator.

**Attack surfaces:** auth endpoints (sign-up, sign-in, recovery, email change, MFA enrolment); every server action and route handler that takes an ID; Supabase REST/GraphQL/RPC endpoints; storage buckets (none in MVP); CSV export; PWA service worker and caches; third-party scripts (none in MVP); CI/CD and environment variables.

---

## 3. Threats and mitigations

Severity is the impact if the mitigation is missing.

| ID | Threat | Sev. | Mitigations (MVP unless noted) |
|---|---|---|---|
| **T-01** | **Object-level authorization / IDOR** — server actions are public POST endpoints; a caller can pass any record ID. | Critical | Never accept `owner_user_id`, `household_id`, role or permission from the client; derive from session. Zod-validate every input. Query through the user-JWT client so RLS filters. Return one generic "not found" for missing *and* forbidden. Integration test per action: user B with A's ID. |
| **T-02** | **RLS off or missing on a table** | Critical | RLS enabled on every table in exposed schemas. CI meta-test fails if any `public` table has `relrowsecurity = false` or lacks a policy per command. `rls-matrix.json` must list exactly the real tables. |
| **T-03** | **INSERT/UPDATE without `WITH CHECK`** → re-parenting a row to another user | Critical | Every INSERT/UPDATE policy has `WITH CHECK (owner_user_id = (select auth.uid()))`. `owner_user_id` immutable via trigger/column grant. pgTAP tests for insert-as-other and re-parent. |
| **T-04** | **Views / SECURITY DEFINER functions bypass RLS** | High | All views `WITH (security_invoker = true)`; no materialized views in exposed schemas. SECURITY DEFINER only in a non-exposed `private` schema, `search_path = ''`, `REVOKE EXECUTE` from `public, anon`, check `auth.uid()` inside. CI allowlist for definer functions. Run Supabase security advisor before release. |
| **T-05** | **Authorization based on user-editable claims** | High | Never use `user_metadata` in policies. Policies use `(select auth.uid())` only. |
| **T-06** | **Direct Supabase API abuse** (public key + user JWT from any client) | High | RLS is the real boundary, so direct calls see the same rows. Disable pg_graphql if unused. Revoke default `anon` privileges on finance tables. Expose only the `public` schema. Revisit locking down Data API exposure further (open question Q-S3). |
| **T-07** | **Secret key leaks to the browser or Git** | Critical | Only `NEXT_PUBLIC_SUPABASE_URL` and the publishable key are public. Secret key lives in a `server-only` module. CI greps the built client bundle for the secret key prefix. gitleaks in pre-commit and CI. Separate Vercel env vars for Preview vs Production; Preview never points at production data. Rotate on any exposure. |
| **T-08** | **Session theft / fixation** | High | Supabase Auth via `@supabase/ssr` cookies: `Secure`, `SameSite=Lax`, HTTPS only. Server verifies identity with `getClaims()`/`getUser()`, never `getSession()` alone. "Sign out of all sessions". Sessions invalidated on password change. HttpOnly cookie trade-off documented (open question Q-S2). |
| **T-09** | **CSRF against mutations** | High | Mutations only via server actions (POST, Origin/Host checked by Next.js) or route handlers with an explicit Origin check. No mutating GET. `experimental.serverActions.allowedOrigins` kept at the same-origin default. |
| **T-10** | **XSS** | High | React escaping; ban `dangerouslySetInnerHTML` via lint. Nonce-based strict CSP, `frame-ancestors 'none'`, HSTS, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Content-Type-Options: nosniff`. No third-party scripts on authenticated pages. Self-hosted fonts. |
| **T-11** | **Account recovery takeover** | High | Supabase built-in recovery; short-lived single-use links; secure email change (confirm on both addresses); re-auth (and MFA if enrolled) before email/password/MFA change, export and deletion; notify old address; rate-limit; responses never reveal whether an account exists; recovery codes; recovery never bypasses MFA. |
| **T-12** | **Credential stuffing / brute force** | High | Supabase Auth rate limits + CAPTCHA on sign-up/sign-in/recovery; breached-password check if available on the plan; MFA (TOTP) offered and prompted. |
| **T-13** | **Logs, analytics or error tracker leak amounts/PII** | High | Structured logs with an allowlist of fields (no request bodies, amounts, names, emails). Error tracker `beforeSend` scrubs bodies, form values, query strings; session replay off. Analytics (if any) carry no amounts or free text. Review Vercel/Supabase log retention. No financial values or meaningful IDs in URLs. |
| **T-14** | **Stale data in caches** (Next.js caches, CDN, service worker) — leaks after sign-out, and after revocation in Phase 3 | Medium (High in Phase 3) | Authenticated finance routes are dynamic / `no-store`. Service worker caches only the app shell and static assets, **never** API/financial responses. Clear client state on sign-out. |
| **T-15** | **CSV export used as an exfiltration channel** | High | Recent re-auth (+ MFA if enrolled), rate limit (e.g. 5/hour), audit event (metadata only), email notice, generated server-side from RLS-scoped queries, streamed directly (no stored file). |
| **T-16** | **CSV/formula injection in exported files** | Medium | Prefix cells starting with `= + - @ \t \r` with `'`; quote all fields; amounts exported as plain unsigned decimals with a separate direction column (avoids leading `-`). Test with `=CMD()` payloads. |
| **T-17** | **Incomplete account deletion** | High | Server job: re-auth → delete all user rows via FK `ON DELETE CASCADE` → `auth.admin.deleteUser` → purge from error tracker/analytics. Test asserts zero rows for the user in every table with `owner_user_id`. Backups retain data until their window expires: disclosed to users; a deletion ledger (user ID hash + timestamp only) lets a restore re-apply deletions. |
| **T-18** | **Resource exhaustion** | Medium | App-level rate limits on server actions/export; payload size caps; pagination caps; payoff engine horizon cap (600 months) and debt-count cap (50). |
| **T-19** | **Supply chain** | High | Lockfile + `npm ci`; minimal dependencies; Dependabot/Renovate; `npm audit` gate (no high/critical); GitHub Actions pinned to commit SHAs; 2FA on GitHub, npm, Vercel, Supabase; protected main branch. |
| **T-20** | **Insider / dashboard access** | Medium | Least-privilege org roles; MFA on provider accounts; no production data in dev/test; access review before launch; provider audit logs enabled. |
| **T-21** | **Money-value integrity** (client sends a manipulated computed total) | Medium | Server never trusts client-computed totals; derives everything from stored rows with the domain engine. Integer cents with DB `CHECK` constraints. |
| **T-22** | *(Phase 3)* **Cross-household leakage** | Critical | Membership never implies row access. Access only via explicit `resource_grants`. Aggregates computed only over rows the viewer is granted, never via a definer function summing everything. |
| **T-23** | *(Phase 3)* **Partner permission mistakes / stale revocation / coercion** | Critical | Permission preview before every grant; default level `summary`; accepting an invite grants nothing; owner-only grant/revoke; revocation effective on the next query; caches and realtime closed; audit log; quiet "leave household and revoke all" with no state-leaking notifications. |
| **T-24** | *(Phase 4)* **Aggregator token theft** | Critical | Separate threat model + vendor review first. Tokens in a non-exposed schema, encrypted (Supabase Vault or envelope encryption), server-job access only, never returned to clients, revoked at provider on disconnect/deletion. |
| **T-25** | *(Phase 4)* **Malicious CSV import** | Medium | Size/row limits, strict parser, no formula evaluation, server validation, preview → commit with rollback, imported rows always owned by `auth.uid()`. |

---

## 4. Authentication decisions for the MVP (guidance, not a compliance claim)

- Supabase Auth only; no custom password or session code.
- Email + password with **email verification required** before any financial data is entered.
- Password policy informed by NIST SP 800-63B Rev. 4: minimum **15 characters** for everyone (a single rule is simpler than per-user rules tied to MFA status); allow ≥ 64 chars and any characters; no composition rules; no forced rotation; breached-password check where the plan supports it; paste and password managers allowed.
- **MFA:** TOTP offered from day one and prompted after first useful session; **step-up (AAL2) required for export, deletion, email change and MFA change** when the user has MFA enrolled.
- No SMS factor.
- **Passkeys:** target phishing-resistant factor; adopt once Supabase support is confirmed stable (TECHNICAL_DECISIONS TD-012). No custom WebAuthn in the MVP.
- Magic links: off in MVP (they shift account security to the email inbox).

---

## 5. Phase 3 sharing model (designed now, not built)

MVP schema rules that keep Phase 3 a contained change:
- Every Restricted table has a non-null, immutable `owner_user_id uuid default auth.uid()` and UUID primary keys.
- Every RLS policy calls one helper, `private.can_access(resource_type, resource_id, required_level)`. In the MVP it checks ownership only; Phase 3 extends that one function.
- No `is_shared` flags and no `household_id` on personal rows.
- An append-only `audit_events` table exists from the MVP (actor, action, resource type/ID, timestamp — no payloads).

Phase 3 design: `households`; `household_members` (role governs membership management only, **never** data access); `resource_grants` (owner, grantee user or household, level `summary | view | contribute | manage`, `can_export`, `expires_at`, `revoked_at`). Grants to a household apply only to current active members. Invitations are single-use, expiring, email-bound and grant nothing on acceptance. Household-owned records need a documented exit rule (copy / keep / delete) decided with product and legal review.

---

## 6. Required security tests

Two synthetic users (A, B) plus anon, against both server actions and direct Supabase REST with each JWT.

**Allowed:** A CRUDs A's accounts, transactions, debts, goals, budgets; A exports only A's data; A deletes A's account and every row is gone; MFA-enrolled A completes a protected action after step-up.

**Denied:** B reads/updates/deletes A's rows by UUID (every action and direct REST) → generic not-found; B inserts with `owner_user_id = A`; B re-parents its own row to A; anyone changes `owner_user_id`; anon reads any finance table; anon/B executes any RPC or definer function; views don't bypass RLS; GraphQL disabled; cross-origin POST to a mutation rejected; export without recent re-auth rejected; rate limits trigger on sign-in, recovery, export; sign-in/recovery don't reveal account existence; stale session after password change rejected.

**Static/CI:** RLS + policies on every public table; no secret-key prefix in client bundle; gitleaks clean; error-tracker/analytics payload fixtures contain no amounts or emails; CSV injection payloads escaped; post-deletion row count = 0 for every owner table.

**Phase 3 (when built):** member with no grants sees nothing; `summary` can't read detail; `view` can't write; `manage` can't re-share; revocation denies the next request incl. after cache/SW reload; leaving a household drops household grants; expired/reused invites rejected; household B can't see household A, including aggregates.

---

## 7. Residual and unresolved technical risks

| ID | Risk | Current position |
|---|---|---|
| Q-S1 | Supabase passkey support maturity | Verify before Phase 1 auth milestone; TOTP is the MVP factor either way. |
| Q-S2 | `@supabase/ssr` cookies are readable by JS (needed by the browser client) | **Resolved 2026-12-12 (TD-021):** no browser client; cookies are HttpOnly, SameSite=Lax, Secure. Proven by e2e. |
| Q-S3 | Direct Data API path stays reachable with the public key | Acceptable because RLS is mandatory and tested; revisit after M2. |
| Q-S4 | Plan-gated features (breached-password check, PITR, custom SMTP, log retention) | Confirm on the chosen plan before any real-user launch (owner decision D-3). |
| Q-S5 | Backup retention vs deletion promise | Disclose window; deletion ledger re-applies on restore. |
| Q-S6 | Next.js caching defaults for the pinned version | Mark finance routes dynamic; add an E2E test that sign-out then back-button shows no data. |

---

## 8. Requires qualified (legal/compliance) review — not claims

Flagged for review, with **no** assertion that any applies: GLBA privacy/safeguards (especially if aggregation is added), CCPA/CPRA and other US state privacy laws, GDPR/UK GDPR if EU/UK users are accepted, privacy notice and terms, "not financial advice" disclaimer wording, breach-notification duties, data residency and subprocessor list, backup retention vs deletion promises, abusive-partner safety design, minors' data in family planning, vendor DPAs, aggregator contracts and CFPB §1033 status.

**Recommended default until reviewed:** US-only, private beta with synthetic or user-entered manual data, no aggregation, no marketing claims about security or compliance.
