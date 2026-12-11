-- Core ledger: profiles, accounts, categories, transactions, transaction lines, derived balances.
-- Spec: docs/DATA_MODEL.md §1–§3, docs/THREAT_MODEL.md T-01/T-02, docs/FINANCIAL_CALCULATION_SPEC.md §2.1.
--
-- Security model (MVP):
--   * Every row has an immutable owner_user_id. Child rows must share their parent's owner
--     (enforced by composite foreign keys on (id, owner_user_id)).
--   * RLS on every table; each policy calls private.can_access(), the single authorization helper
--     that Phase 3 sharing will extend.
--   * Explicit GRANTs to `authenticated` only. Nothing is granted to `anon`.
--   * Money is BIGINT cents bounded by |x| <= 10^12; currency is USD only for now.

-- ---------------------------------------------------------------------------
-- Private schema: helpers that are never exposed through the Data API.
-- ---------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- The one authorization helper (DATA_MODEL §1.3). MVP: owner only.
-- p_level is 'view' or 'manage'; Phase 3 adds resource_grants lookups here.
create or replace function private.can_access(
  p_resource_type text,
  p_owner_user_id uuid,
  p_level text default 'view'
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_owner_user_id is not null
     and p_owner_user_id = (select auth.uid());
$$;
revoke all on function private.can_access(text, uuid, text) from public, anon;
grant execute on function private.can_access(text, uuid, text) to authenticated;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Ownership can never move between users (DATA_MODEL §1.1).
create or replace function private.forbid_owner_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.owner_user_id is distinct from old.owner_user_id then
    raise exception 'owner_user_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on all functions in schema private from public, anon;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  currency char(3) not null default 'USD' check (currency = 'USD'),
  time_zone text not null default 'America/New_York' check (char_length(time_zone) between 1 and 64),
  budget_month_start_day smallint not null default 1 check (budget_month_start_day = 1),
  onboarding_focus text[] not null default '{}'
    check (onboarding_focus <@ array['budget', 'debt', 'savings', 'net_worth']::text[]),
  planned_monthly_income_cents bigint check (planned_monthly_income_cents between 0 and 1000000000000),
  income_varies boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table public.profiles is 'One row per user. No date of birth, address, employer or government ID is ever stored.';

create or replace function private.forbid_profile_user_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'user_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_user_immutable before update on public.profiles
  for each row execute function private.forbid_profile_user_change();
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- accounts (balance is derived from transactions, never stored)
-- ---------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  kind text not null check (kind in ('asset', 'liability')),
  subtype text not null,
  currency char(3) not null default 'USD' check (currency = 'USD'),
  opened_on date check (opened_on between date '1900-01-01' and date '2200-12-31'),
  archived_at timestamptz,
  source text not null default 'manual' check (source = 'manual'),
  last4 text check (last4 ~ '^[0-9]{4}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, owner_user_id),
  constraint accounts_subtype_matches_kind check (
    (kind = 'asset' and subtype in ('checking', 'savings', 'cash', 'investment', 'property', 'other'))
    or (kind = 'liability' and subtype in ('credit_card', 'loan', 'mortgage', 'other'))
  )
);
create index accounts_owner_idx on public.accounts (owner_user_id);

create trigger accounts_owner_immutable before update on public.accounts
  for each row execute function private.forbid_owner_change();
create trigger accounts_updated_at before update on public.accounts
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- categories (two-level tree, seeded per user)
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  parent_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 50),
  category_group text not null check (category_group in ('income', 'expense')),
  essential boolean not null default false,
  system_key text check (system_key in ('interest', 'fees', 'uncategorized')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, owner_user_id),
  unique (owner_user_id, system_key),
  check (parent_id is null or parent_id <> id),
  foreign key (parent_id, owner_user_id) references public.categories (id, owner_user_id) on delete cascade
);
create index categories_owner_idx on public.categories (owner_user_id);
create index categories_parent_idx on public.categories (parent_id);

-- Depth <= 2, same group as parent, and system categories cannot be removed or re-purposed.
create or replace function private.check_category()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent_parent_id uuid;
  parent_group text;
begin
  if tg_op = 'DELETE' then
    if old.system_key is not null and exists (select 1 from auth.users u where u.id = old.owner_user_id) then
      raise exception 'system categories cannot be deleted' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.system_key is not null then
    if new.system_key is distinct from old.system_key
       or new.category_group is distinct from old.category_group
       or new.parent_id is distinct from old.parent_id
       or new.deleted_at is not null then
      raise exception 'system categories can only be renamed' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'INSERT' and new.system_key is not null and current_user in ('authenticated', 'anon') then
    raise exception 'system categories are created by the app' using errcode = '42501';
  end if;

  if new.parent_id is not null then
    select c.parent_id, c.category_group into parent_parent_id, parent_group
      from public.categories c where c.id = new.parent_id;
    if parent_parent_id is not null then
      raise exception 'categories can be at most two levels deep' using errcode = '23514';
    end if;
    if parent_group is distinct from new.category_group then
      raise exception 'a subcategory must be in the same group as its parent' using errcode = '23514';
    end if;
    if exists (select 1 from public.categories c where c.parent_id = new.id) then
      raise exception 'a category with subcategories cannot become a subcategory' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger categories_check before insert or update or delete on public.categories
  for each row execute function private.check_category();
create trigger categories_owner_immutable before update on public.categories
  for each row execute function private.forbid_owner_change();
create trigger categories_updated_at before update on public.categories
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- transactions (amount_cents = signed change to this account's balance)
-- ---------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  occurred_on date not null check (occurred_on between date '1900-01-01' and date '2200-12-31'),
  type text not null check (type in ('income', 'expense', 'transfer', 'adjustment')),
  amount_cents bigint not null check (amount_cents <> 0 and amount_cents between -1000000000000 and 1000000000000),
  payee text check (char_length(payee) <= 100),
  note text check (char_length(note) <= 500),
  transfer_group_id uuid,
  source text not null default 'manual' check (source = 'manual'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, owner_user_id),
  foreign key (account_id, owner_user_id) references public.accounts (id, owner_user_id) on delete cascade,
  check ((type = 'transfer') = (transfer_group_id is not null))
);
create index transactions_owner_date_idx on public.transactions (owner_user_id, occurred_on desc);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_transfer_group_idx on public.transactions (transfer_group_id) where transfer_group_id is not null;

create trigger transactions_owner_immutable before update on public.transactions
  for each row execute function private.forbid_owner_change();
create trigger transactions_updated_at before update on public.transactions
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- transaction_lines (category splits; required for income/expense)
-- ---------------------------------------------------------------------------
create table public.transaction_lines (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  transaction_id uuid not null,
  category_id uuid not null,
  amount_cents bigint not null check (amount_cents <> 0 and amount_cents between -1000000000000 and 1000000000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (transaction_id, owner_user_id) references public.transactions (id, owner_user_id) on delete cascade,
  foreign key (category_id, owner_user_id) references public.categories (id, owner_user_id)
);
create index transaction_lines_txn_idx on public.transaction_lines (transaction_id);
create index transaction_lines_category_idx on public.transaction_lines (category_id);

create trigger transaction_lines_owner_immutable before update on public.transaction_lines
  for each row execute function private.forbid_owner_change();
create trigger transaction_lines_updated_at before update on public.transaction_lines
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Deferred integrity checks, evaluated at commit (DATA_MODEL §3).
-- ---------------------------------------------------------------------------

-- Income/expense: lines exist and sum to the amount, in the matching category group.
-- Transfer/adjustment: no lines.
create or replace function private.check_transaction_lines(p_transaction_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  t_type text;
  t_amount bigint;
  line_count integer;
  line_sum numeric;
  wrong_group integer;
begin
  select tx.type, tx.amount_cents into t_type, t_amount from public.transactions tx where tx.id = p_transaction_id;
  if not found then
    return; -- deleted; lines cascade
  end if;

  select count(*), coalesce(sum(l.amount_cents), 0),
         count(*) filter (where c.category_group <> case t_type when 'income' then 'income' else 'expense' end)
    into line_count, line_sum, wrong_group
    from public.transaction_lines l
    join public.categories c on c.id = l.category_id
   where l.transaction_id = p_transaction_id;

  if t_type in ('transfer', 'adjustment') then
    if line_count > 0 then
      raise exception 'transfers and balance adjustments have no categories' using errcode = '23514';
    end if;
  else
    if line_count = 0 then
      raise exception 'income and expense transactions need a category' using errcode = '23514';
    end if;
    if line_sum <> t_amount then
      raise exception 'category amounts must add up to the transaction amount' using errcode = '23514';
    end if;
    if wrong_group > 0 then
      raise exception 'category group does not match the transaction type' using errcode = '23514';
    end if;
  end if;
end;
$$;

-- Transfers: exactly two legs, same owner, different accounts, same date, opposite amounts.
-- SECURITY DEFINER so it sees every leg in the group, including rows another user's RLS would hide:
-- nobody can attach a leg to someone else's transfer group.
create or replace function private.check_transfer_group(p_group uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  legs integer;
  owners integer;
  accts integer;
  dates integer;
  total numeric;
begin
  if p_group is null then
    return;
  end if;
  select count(*), count(distinct owner_user_id), count(distinct account_id), count(distinct occurred_on),
         coalesce(sum(amount_cents), 0)
    into legs, owners, accts, dates, total
    from public.transactions
   where transfer_group_id = p_group;
  if legs = 0 then
    return; -- whole transfer deleted
  end if;
  if legs <> 2 or owners <> 1 or accts <> 2 or dates <> 1 or total <> 0 then
    raise exception 'a transfer needs two legs on different accounts, on the same date, with opposite amounts'
      using errcode = '23514';
  end if;
end;
$$;

create or replace function private.transactions_deferred_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op <> 'DELETE' then
    perform private.check_transaction_lines(new.id);
    perform private.check_transfer_group(new.transfer_group_id);
  end if;
  if tg_op <> 'INSERT' then
    perform private.check_transfer_group(old.transfer_group_id);
  end if;
  return null;
end;
$$;

create or replace function private.lines_deferred_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op <> 'DELETE' then
    perform private.check_transaction_lines(new.transaction_id);
  end if;
  if tg_op <> 'INSERT' then
    perform private.check_transaction_lines(old.transaction_id);
  end if;
  return null;
end;
$$;

create constraint trigger transactions_integrity
  after insert or update or delete on public.transactions
  deferrable initially deferred
  for each row execute function private.transactions_deferred_check();

create constraint trigger transaction_lines_integrity
  after insert or update or delete on public.transaction_lines
  deferrable initially deferred
  for each row execute function private.lines_deferred_check();

-- ---------------------------------------------------------------------------
-- Derived balances (FINANCIAL_CALCULATION_SPEC §2.1): assets positive, liabilities negative.
-- security_invoker so the caller's RLS applies.
-- ---------------------------------------------------------------------------
create view public.account_balances
with (security_invoker = true)
as
select a.id as account_id,
       a.owner_user_id,
       a.currency,
       coalesce(sum(t.amount_cents) filter (where t.deleted_at is null), 0)::bigint as balance_cents,
       max(t.occurred_on) filter (where t.deleted_at is null) as last_activity_on
  from public.accounts a
  left join public.transactions t on t.account_id = a.id
 where a.deleted_at is null
 group by a.id, a.owner_user_id, a.currency;

-- ---------------------------------------------------------------------------
-- Sign-up: create the profile and default categories.
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := new.id;
begin
  insert into public.profiles (user_id) values (uid);

  insert into public.categories (owner_user_id, name, category_group, essential, system_key)
  values
    (uid, 'Paycheck', 'income', false, null),
    (uid, 'Other income', 'income', false, null),
    (uid, 'Housing', 'expense', true, null),
    (uid, 'Utilities', 'expense', true, null),
    (uid, 'Groceries', 'expense', true, null),
    (uid, 'Transportation', 'expense', true, null),
    (uid, 'Health', 'expense', true, null),
    (uid, 'Insurance', 'expense', true, null),
    (uid, 'Childcare', 'expense', true, null),
    (uid, 'Debt payments', 'expense', true, null),
    (uid, 'Dining out', 'expense', false, null),
    (uid, 'Entertainment', 'expense', false, null),
    (uid, 'Shopping', 'expense', false, null),
    (uid, 'Personal care', 'expense', false, null),
    (uid, 'Gifts and giving', 'expense', false, null),
    (uid, 'Saving', 'expense', false, null),
    (uid, 'Interest charges', 'expense', false, 'interest'),
    (uid, 'Fees', 'expense', false, 'fees'),
    (uid, 'Uncategorized', 'expense', false, 'uncategorized');
  return new;
end;
$$;
-- Private functions: nobody but `authenticated` (via policies and triggers) may run them,
-- and the private schema is not exposed through the Data API.
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;
revoke all on function private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row-level security and grants.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_lines enable row level security;

revoke all on public.profiles, public.accounts, public.categories, public.transactions,
  public.transaction_lines, public.account_balances from public, anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.accounts, public.categories, public.transactions,
  public.transaction_lines to authenticated;
grant select on public.account_balances to authenticated;

-- profiles: created by the sign-up trigger, removed by account deletion.
create policy profiles_select on public.profiles for select to authenticated
  using (private.can_access('profile', user_id, 'view'));
create policy profiles_update on public.profiles for update to authenticated
  using (private.can_access('profile', user_id, 'manage'))
  with check (private.can_access('profile', user_id, 'manage'));

create policy accounts_select on public.accounts for select to authenticated
  using (private.can_access('account', owner_user_id, 'view'));
create policy accounts_insert on public.accounts for insert to authenticated
  with check (private.can_access('account', owner_user_id, 'manage'));
create policy accounts_update on public.accounts for update to authenticated
  using (private.can_access('account', owner_user_id, 'manage'))
  with check (private.can_access('account', owner_user_id, 'manage'));
create policy accounts_delete on public.accounts for delete to authenticated
  using (private.can_access('account', owner_user_id, 'manage'));

create policy categories_select on public.categories for select to authenticated
  using (private.can_access('category', owner_user_id, 'view'));
create policy categories_insert on public.categories for insert to authenticated
  with check (private.can_access('category', owner_user_id, 'manage'));
create policy categories_update on public.categories for update to authenticated
  using (private.can_access('category', owner_user_id, 'manage'))
  with check (private.can_access('category', owner_user_id, 'manage'));
create policy categories_delete on public.categories for delete to authenticated
  using (private.can_access('category', owner_user_id, 'manage'));

create policy transactions_select on public.transactions for select to authenticated
  using (private.can_access('transaction', owner_user_id, 'view'));
create policy transactions_insert on public.transactions for insert to authenticated
  with check (private.can_access('transaction', owner_user_id, 'manage'));
create policy transactions_update on public.transactions for update to authenticated
  using (private.can_access('transaction', owner_user_id, 'manage'))
  with check (private.can_access('transaction', owner_user_id, 'manage'));
create policy transactions_delete on public.transactions for delete to authenticated
  using (private.can_access('transaction', owner_user_id, 'manage'));

create policy transaction_lines_select on public.transaction_lines for select to authenticated
  using (private.can_access('transaction', owner_user_id, 'view'));
create policy transaction_lines_insert on public.transaction_lines for insert to authenticated
  with check (private.can_access('transaction', owner_user_id, 'manage'));
create policy transaction_lines_update on public.transaction_lines for update to authenticated
  using (private.can_access('transaction', owner_user_id, 'manage'))
  with check (private.can_access('transaction', owner_user_id, 'manage'));
create policy transaction_lines_delete on public.transaction_lines for delete to authenticated
  using (private.can_access('transaction', owner_user_id, 'manage'));
