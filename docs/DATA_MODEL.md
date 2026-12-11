# Data Model

**Status:** v1 logical model, accepted for Phase 1. Physical DDL is written in M0–M2 migrations and must match this document (update this file in the same PR when it changes).
**Last updated:** 2026-12-10

---

## 1. Ownership principles

1. **Private by default.** Every Restricted row belongs to exactly one user through a non-null, **immutable** `owner_user_id uuid default auth.uid()` (trigger rejects changes).
2. **No sharing in the MVP.** There is no `household_id`, `is_shared` or `visibility` column on personal rows — sharing will never be a flag.
3. **One authorization helper.** Every RLS policy calls `private.can_access(resource_type, resource_id, required_level)`. MVP body: `owner_user_id = (select auth.uid())`. Phase 3 extends this one function with grants.
4. **IDs** are UUIDv4 (opaque, non-sequential). Money is `BIGINT` cents + `currency CHAR(3) DEFAULT 'USD'`. Rates are `NUMERIC(9,6)`. Calendar dates are `DATE`; event times are `TIMESTAMPTZ`.
5. Every table: `created_at`, `updated_at`; user-deletable records also have `deleted_at` (soft delete, undo window) — hard-deleted by the purge job after 30 days or on account deletion.
6. Every table in `public` has RLS enabled, explicit `GRANT`s to `authenticated` only (none to `anon`), and policies for each command with `WITH CHECK` on insert/update.

---

## 2. Entities (MVP)

```
auth.users (Supabase)
  └─1:1─ profiles
  └─1:N─ accounts ──1:N── transactions ──1:N── transaction_lines (splits)
  │          └─1:1 (liabilities only)── debt_terms
  └─1:N─ categories (2-level tree)
  └─1:N─ budgets (one per month) ──1:N── budget_lines ──N:1── categories
  └─1:N─ recurring_items
  └─1:N─ goals ──N:M── accounts (goal_accounts) ; goals ──1:N── goal_contributions
  └─1:N─ debt_plans (saved payoff scenarios: inputs only)
  └─1:N─ next_action_states (dismiss/snooze)
  └─1:N─ audit_events (append-only, metadata only)
```

| Table | Key columns | Notes |
|---|---|---|
| **profiles** | `user_id PK → auth.users`, `display_name`, `currency` ('USD'), `time_zone` (IANA, default `America/New_York`), `budget_month_start_day` (1 in MVP), `onboarding_focus text[]`, `planned_monthly_income_cents` nullable, `income_varies bool` | Owner = `user_id`. No DOB, address, employer, SSN — never collected. |
| **accounts** | `id`, `owner_user_id`, `name`, `kind` (`asset`/`liability`), `subtype` (checking, savings, cash, investment, property, credit_card, loan, mortgage, other), `currency`, `opened_on DATE`, `archived_at`, `source` ('manual'; 'linked' reserved), `last4` nullable (optional, user-entered) | Balance is **derived** (Σ transactions), never stored as truth. A cached `balance_cents` may be added later only as a verified materialization. |
| **transactions** | `id`, `owner_user_id`, `account_id`, `date DATE`, `type` (`income`/`expense`/`transfer`/`adjustment`), `amount_cents BIGINT` (signed change to this account), `payee` (text ≤ 100), `note` (≤ 500), `transfer_group_id` nullable, `recurring_item_id` nullable, `source` ('manual'; 'import' reserved), `external_id` nullable, `import_batch_id` nullable | `account_id` must belong to the same owner (enforced by FK + policy + trigger). Transfers: exactly two legs, same owner, opposite amounts (deferred constraint trigger). |
| **transaction_lines** | `id`, `transaction_id`, `owner_user_id`, `category_id`, `amount_cents` | Σ lines = parent amount (constraint trigger). Required for income/expense (one line when not split). None for transfer/adjustment. |
| **categories** | `id`, `owner_user_id`, `parent_id` nullable (max depth 2), `name`, `group` (`income`/`expense`), `essential bool`, `system_key` nullable (interest, fees, uncategorized) | Seeded per user on sign-up; system categories undeletable. |
| **budgets** | `id`, `owner_user_id`, `month DATE` (first of month), unique (`owner_user_id`, `month`) | |
| **budget_lines** | `id`, `budget_id`, `owner_user_id`, `category_id`, `planned_cents ≥ 0` | Unique per (budget, category). Savings/extra-debt planned via categories in an expense-side "Saving & debt" group. |
| **recurring_items** | `id`, `owner_user_id`, `name`, `type` (income/expense), `amount_cents`, `category_id`, `account_id` nullable, `cadence` (monthly in MVP; weekly/biweekly/annual reserved), `day_of_month`, `starts_on`, `ends_on` | Used to pre-fill budgets and onboarding. Never auto-creates transactions in MVP. |
| **debt_terms** | `account_id PK → accounts (liability)`, `owner_user_id`, `apr NUMERIC(9,6)`, `min_payment_cents`, `due_day`, `rate_type` ('fixed'), `promo_apr`/`promo_ends_on` (reserved, Phase 2) | APR and minimum nullable → engine reports `missing_inputs`. |
| **debt_plans** | `id`, `owner_user_id`, `name`, `strategy`, `extra_monthly_cents`, `custom_order uuid[]`, `start_month DATE`, `is_active bool`, `spec_version` | Stores **inputs only**; results are recomputed (never stored as truth). |
| **goals** | `id`, `owner_user_id`, `name`, `kind` (emergency/sinking/custom), `target_cents`, `target_date` nullable, `planned_monthly_cents` nullable, `rate_kind` (none/apy/apr_monthly), `rate NUMERIC(9,6)` nullable, `manual_funded_cents` nullable, `achieved_at` | Funding = linked accounts' balances **or** manual funded amount + contributions (one mode per goal). |
| **goal_accounts** | `goal_id`, `account_id`, `owner_user_id` | Both must share the owner. |
| **goal_contributions** | `id`, `goal_id`, `owner_user_id`, `date`, `amount_cents` | Manual-mode goals only. |
| **next_action_states** | `owner_user_id`, `rule_key`, `subject_id` nullable, `dismissed_until DATE` | |
| **audit_events** | `id`, `actor_user_id`, `action` (enum), `resource_type`, `resource_id`, `occurred_at`, `ip_hash` | Append-only (no update/delete grants). **No payloads, no amounts.** Owner can read own events. |
| **deletion_ledger** (`private` schema) | `user_id_hash`, `requested_at`, `completed_at` | Not exposed. Lets a backup restore re-apply deletions. |

**Enums** (Postgres enums or check constraints): `account_kind`, `account_subtype`, `txn_type`, `category_group`, `goal_kind`, `debt_strategy`, `resource_type` (`account, transaction, category, budget, goal, debt_plan, recurring_item` — reserved for Phase 3 grants), `audit_action`.

### 2.1 As built (migration `20261211070000_core_ledger.sql`, 2026-12-11)
Built: `profiles`, `accounts`, `categories`, `transactions`, `transaction_lines`, view `account_balances`. Differences from the table above, deliberate:
- Column names: `transactions.date` → **`occurred_on`** and `categories.group` → **`category_group`** (avoid SQL keywords).
- `private.can_access(resource_type, owner_user_id, level)` takes the row's owner instead of its id, so policies don't need a lookup per row. Phase 3 adds the grant lookup inside it (it can still use the id from the row).
- Child-owner rule is enforced by **composite foreign keys** on `(id, owner_user_id)` rather than a trigger.
- Not yet added (arrive with their features): `transactions.recurring_item_id`, `external_id`, `import_batch_id`; `source` allows only `'manual'`.
- `amount_cents` must be non-zero. Income/expense lines must use a category of the matching group.
- Sign-up seeds 19 categories (3 system: Interest charges, Fees, Uncategorized). System categories can be renamed only.
- Deferred checks run at commit, so a transaction and its lines (or both transfer legs) must be written in one database transaction. The app will do this through RPC functions in M2.

---

## 3. Integrity constraints (DB-enforced)
- `amount_cents` and all `_cents` columns: `BIGINT`, bounded `|x| ≤ 10^12`; `planned_cents`, `target_cents`, `min_payment_cents ≥ 0`.
- `apr`, `rate` between 0 and 1 (0%–100%).
- `owner_user_id` immutable; child rows' owner must equal parent's owner (trigger).
- Transfer pair constraint; split sum constraint; category depth ≤ 2; `debt_terms` only on liability accounts.
- `ON DELETE CASCADE` from `auth.users` → `profiles` and every owner table (verified by the deletion test).

---

## 4. Private vs shared separation

| | MVP (Phase 1) | Phase 3 (designed, not built) |
|---|---|---|
| Personal records | Owned by one user; only that user can access | Unchanged. Still owned by one user; visible to others **only** through an explicit `resource_grants` row |
| Household | Does not exist | `households`, `household_members(role: admin|member)` — role controls membership only, never data access |
| Shared records | None | Records explicitly owned by a household (e.g. a joint goal), with a documented exit rule (copy/keep/delete) |
| Grants | None | `resource_grants(resource_type, resource_id, owner_user_id, grantee_user_id \| grantee_household_id, level: summary\|view\|contribute\|manage, can_export, expires_at, revoked_at)`; owner-only create/revoke |
| UI | Single "Personal" space | Space switcher; every shared item badged; permission preview before sharing |

Because sharing is additive (new tables + one helper function), the MVP schema needs **no migration of personal rows** to enable Phase 3.

---

## 5. Export

- **Format:** a ZIP of UTF-8 CSV files, one per entity: `accounts.csv`, `transactions.csv` (with split lines flattened), `categories.csv`, `budgets.csv`, `recurring_items.csv`, `goals.csv`, `goal_contributions.csv`, `debts.csv`, `debt_plans.csv`, plus `README.txt` describing columns and conventions.
- **Amounts** are written as unsigned decimal strings (`1234.50`) with a separate `direction` column (`in`/`out`) plus `currency` — avoids leading `-` (CSV-injection hardening) and float formatting.
- **CSV-injection escaping** on every text cell starting with `= + - @ \t \r`.
- Scope: only the requester's own rows (RLS-scoped queries). Generated server-side and streamed; not stored.
- Requires recent re-authentication (+ MFA if enrolled); rate-limited; audit event written.
- Round-trip test: export → parse → cents equal the source.

---

## 6. Retention and deletion

| Data | Retention |
|---|---|
| Active account data | Until the user deletes it or the account |
| Soft-deleted records | Hard-deleted 30 days after `deleted_at` (undo window is 10 s in UI; restore-from-trash is backlog) |
| Account deletion | Immediately: sessions revoked, account disabled, all rows deleted via cascade, auth user deleted. Error-tracker/analytics identifiers purged. |
| Backups (Pro plan) | Age out per provider schedule (7 days on Supabase Pro as of 2026-12-10). Disclosed in the privacy notice. Deletion ledger re-applies deletions after any restore. |
| Audit events | 1 year, then purged (assumption; confirm with legal review) |
| Server logs | Provider default, no financial data in them; review retention before launch |

The exact windows (30 days, 1 year) are **assumptions** pending qualified review (THREAT_MODEL §8).

---

## 7. Phase 2 additions (reserved)
`plans` (type: home | family | custom; inputs JSONB validated by Zod schema versions; never stores results), `plan_scenarios` (best/base/conservative input overrides), `asset_valuations` (manual dated values for property). All follow the same ownership rules.
