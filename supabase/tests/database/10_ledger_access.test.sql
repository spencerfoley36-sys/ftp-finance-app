-- Allowed and denied access for the core ledger, plus DB-enforced integrity rules.
-- Synthetic users only. Everything runs in one transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

-- Two synthetic users. The sign-up trigger creates their profiles and categories.
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'alex@example.test'),
  ('22222222-2222-4222-8222-222222222222', 'blair@example.test');

select is((select count(*) from public.profiles where user_id = '11111111-1111-4111-8111-111111111111'), 1::bigint,
  'sign-up creates a profile');
select is((select count(*) from public.categories where owner_user_id = '11111111-1111-4111-8111-111111111111'), 19::bigint,
  'sign-up seeds 19 categories');
select is((select count(*) from public.categories
            where owner_user_id = '11111111-1111-4111-8111-111111111111' and system_key is not null), 3::bigint,
  'three of them are system categories');

-- ============================== Alex (owner) ==============================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select lives_ok($$
  insert into public.accounts (id, name, kind, subtype) values
    ('a0000000-0000-4000-8000-000000000001', 'Everyday checking', 'asset', 'checking'),
    ('a0000000-0000-4000-8000-000000000002', 'Rainy day', 'asset', 'savings'),
    ('a0000000-0000-4000-8000-000000000003', 'Card', 'liability', 'credit_card')
$$, 'owner can add accounts (owner defaults to the signed-in user)');

select lives_ok($$
  do $d$
  declare
    paycheck uuid := (select id from public.categories where name = 'Paycheck');
    groceries uuid := (select id from public.categories where name = 'Groceries');
    dining uuid := (select id from public.categories where name = 'Dining out');
  begin
    set constraints all deferred; -- earlier blocks switched to immediate
    insert into public.transactions (id, account_id, occurred_on, type, amount_cents)
      values ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', '2027-01-15', 'income', 250000);
    insert into public.transaction_lines (transaction_id, category_id, amount_cents)
      values ('b0000000-0000-4000-8000-000000000001', paycheck, 250000);

    insert into public.transactions (id, account_id, occurred_on, type, amount_cents)
      values ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000003', '2027-01-16', 'expense', -12345);
    insert into public.transaction_lines (transaction_id, category_id, amount_cents) values
      ('b0000000-0000-4000-8000-000000000002', groceries, -10000),
      ('b0000000-0000-4000-8000-000000000002', dining, -2345);
    set constraints all immediate;
  end
  $d$;
$$, 'owner can add income and a split expense whose lines add up');

select lives_ok($$
  do $d$
  begin
    set constraints all deferred; -- earlier blocks switched to immediate
    insert into public.transactions (account_id, occurred_on, type, amount_cents, transfer_group_id) values
      ('a0000000-0000-4000-8000-000000000001', '2027-01-20', 'transfer', -50000, 'c0000000-0000-4000-8000-000000000001'),
      ('a0000000-0000-4000-8000-000000000002', '2027-01-20', 'transfer', 50000, 'c0000000-0000-4000-8000-000000000001');
    set constraints all immediate;
  end
  $d$;
$$, 'owner can add a two-leg transfer between own accounts');

select results_eq(
  $$ select account_id::text, balance_cents from public.account_balances order by account_id $$,
  $$ values ('a0000000-0000-4000-8000-000000000001', 200000::bigint),
            ('a0000000-0000-4000-8000-000000000002', 50000::bigint),
            ('a0000000-0000-4000-8000-000000000003', -12345::bigint) $$,
  'balances are derived from transactions (liabilities negative)'
);

select throws_ok($$ update public.accounts set owner_user_id = '22222222-2222-4222-8222-222222222222'
                     where id = 'a0000000-0000-4000-8000-000000000001' $$,
  '42501', null, 'an account cannot be handed to another user');

select throws_ok($$
  do $d$
  begin
    set constraints all deferred; -- earlier blocks switched to immediate
    insert into public.transactions (id, account_id, occurred_on, type, amount_cents)
      values ('b0000000-0000-4000-8000-000000000009', 'a0000000-0000-4000-8000-000000000001', '2027-01-17', 'expense', -5000);
    insert into public.transaction_lines (transaction_id, category_id, amount_cents)
      values ('b0000000-0000-4000-8000-000000000009', (select id from public.categories where name = 'Groceries'), -4000);
    set constraints all immediate;
  end
  $d$;
$$, '23514', 'category amounts must add up to the transaction amount', 'split lines must sum to the amount');

select throws_ok($$
  do $d$
  begin
    set constraints all deferred; -- earlier blocks switched to immediate
    insert into public.transactions (id, account_id, occurred_on, type, amount_cents)
      values ('b0000000-0000-4000-8000-00000000000a', 'a0000000-0000-4000-8000-000000000001', '2027-01-17', 'expense', -5000);
    set constraints all immediate;
  end
  $d$;
$$, '23514', 'income and expense transactions need a category', 'an expense needs a category');

select throws_ok($$
  do $d$
  begin
    set constraints all deferred; -- earlier blocks switched to immediate
    insert into public.transactions (id, account_id, occurred_on, type, amount_cents)
      values ('b0000000-0000-4000-8000-00000000000b', 'a0000000-0000-4000-8000-000000000001', '2027-01-17', 'expense', -5000);
    insert into public.transaction_lines (transaction_id, category_id, amount_cents)
      values ('b0000000-0000-4000-8000-00000000000b', (select id from public.categories where name = 'Paycheck'), -5000);
    set constraints all immediate;
  end
  $d$;
$$, '23514', 'category group does not match the transaction type', 'an expense cannot use an income category');

select throws_ok($$
  do $d$
  begin
    set constraints all deferred; -- earlier blocks switched to immediate
    insert into public.transactions (account_id, occurred_on, type, amount_cents, transfer_group_id) values
      ('a0000000-0000-4000-8000-000000000001', '2027-01-21', 'transfer', -1000, 'c0000000-0000-4000-8000-000000000002');
    set constraints all immediate;
  end
  $d$;
$$, '23514', null, 'a transfer with one leg is rejected');

select throws_ok($$
  do $d$
  begin
    set constraints all deferred; -- earlier blocks switched to immediate
    insert into public.transactions (account_id, occurred_on, type, amount_cents, transfer_group_id) values
      ('a0000000-0000-4000-8000-000000000001', '2027-01-21', 'transfer', -1000, 'c0000000-0000-4000-8000-000000000003'),
      ('a0000000-0000-4000-8000-000000000002', '2027-01-21', 'transfer', 999, 'c0000000-0000-4000-8000-000000000003');
    set constraints all immediate;
  end
  $d$;
$$, '23514', null, 'transfer legs must cancel out exactly');

select throws_ok($$ insert into public.transactions (account_id, occurred_on, type, amount_cents)
                    values ('a0000000-0000-4000-8000-000000000001', '2027-01-21', 'income', 0) $$,
  '23514', null, 'zero amounts are rejected');
select throws_ok($$ insert into public.transactions (account_id, occurred_on, type, amount_cents)
                    values ('a0000000-0000-4000-8000-000000000001', '2027-01-21', 'income', 1000000000001) $$,
  '23514', null, 'amounts above $10 billion are rejected');
select throws_ok($$ insert into public.accounts (name, kind, subtype) values ('Odd', 'asset', 'mortgage') $$,
  '23514', null, 'subtype must match the account kind');

select lives_ok($$
  insert into public.categories (name, category_group, parent_id)
  values ('Snacks', 'expense', (select id from public.categories where name = 'Groceries'))
$$, 'a subcategory can sit under a top-level category');
select throws_ok($$
  insert into public.categories (name, category_group, parent_id)
  values ('Too deep', 'expense', (select id from public.categories where name = 'Snacks'))
$$, '23514', 'categories can be at most two levels deep', 'categories are at most two levels deep');

select throws_ok($$ delete from public.categories where system_key = 'uncategorized' $$,
  '42501', null, 'system categories cannot be deleted');
select throws_ok($$ insert into public.categories (name, category_group, system_key) values ('Sneaky', 'expense', 'fees') $$,
  '42501', null, 'users cannot create system categories');

-- ============================== Blair (another user) ==============================
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select is((select count(*) from public.accounts), 0::bigint, 'another user sees none of the owner''s accounts');
select is((select count(*) from public.transactions), 0::bigint, '... or transactions');
select is((select count(*) from public.transaction_lines), 0::bigint, '... or category splits');
select is((select count(*) from public.account_balances), 0::bigint, '... or balances');
select is((select count(*) from public.profiles), 1::bigint, '... and only their own profile');
select is((select count(*) from public.categories where owner_user_id <> '22222222-2222-4222-8222-222222222222'), 0::bigint,
  '... and only their own categories');

update public.accounts set name = 'hijacked' where id = 'a0000000-0000-4000-8000-000000000001';
delete from public.accounts where id = 'a0000000-0000-4000-8000-000000000002';
update public.profiles set display_name = 'hijacked' where user_id = '11111111-1111-4111-8111-111111111111';

select throws_ok($$ insert into public.transactions (account_id, occurred_on, type, amount_cents)
                    values ('a0000000-0000-4000-8000-000000000001', '2027-01-22', 'adjustment', 100) $$,
  '23503', null, 'another user cannot post into the owner''s account');
select throws_ok($$ insert into public.transactions (owner_user_id, account_id, occurred_on, type, amount_cents)
                    values ('11111111-1111-4111-8111-111111111111', 'a0000000-0000-4000-8000-000000000001', '2027-01-22', 'adjustment', 100) $$,
  '42501', null, 'another user cannot write rows owned by the owner');

select throws_ok($$
  do $d$
  begin
    set constraints all deferred; -- earlier blocks switched to immediate
    insert into public.accounts (id, name, kind, subtype)
      values ('a0000000-0000-4000-8000-0000000000b1', 'Blair checking', 'asset', 'checking');
    insert into public.transactions (account_id, occurred_on, type, amount_cents, transfer_group_id) values
      ('a0000000-0000-4000-8000-0000000000b1', '2027-01-20', 'transfer', -50000, 'c0000000-0000-4000-8000-000000000001');
    set constraints all immediate;
  end
  $d$;
$$, '23514', null, 'another user cannot attach a leg to the owner''s transfer');

-- ============================== Signed out ==============================
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.accounts $$, '42501', null, 'signed-out visitors cannot read accounts');
select throws_ok($$ select count(*) from public.account_balances $$, '42501', null, 'signed-out visitors cannot read balances');

-- ============================== Checks as the database owner ==============================
reset role;
select is((select name from public.accounts where id = 'a0000000-0000-4000-8000-000000000001'), 'Everyday checking',
  'the other user''s update changed nothing');
select is((select count(*) from public.accounts where id = 'a0000000-0000-4000-8000-000000000002'), 1::bigint,
  'the other user''s delete removed nothing');
select is((select display_name from public.profiles where user_id = '11111111-1111-4111-8111-111111111111'), null,
  'the other user could not edit the owner''s profile');

delete from auth.users where id = '11111111-1111-4111-8111-111111111111';
select is(
  (select (select count(*) from public.profiles where user_id = '11111111-1111-4111-8111-111111111111')
        + (select count(*) from public.accounts where owner_user_id = '11111111-1111-4111-8111-111111111111')
        + (select count(*) from public.categories where owner_user_id = '11111111-1111-4111-8111-111111111111')
        + (select count(*) from public.transactions where owner_user_id = '11111111-1111-4111-8111-111111111111')
        + (select count(*) from public.transaction_lines where owner_user_id = '11111111-1111-4111-8111-111111111111')),
  0::bigint,
  'deleting a user removes every row they own'
);

select * from finish();
rollback;
