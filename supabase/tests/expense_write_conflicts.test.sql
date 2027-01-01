create schema if not exists extensions;
create extension if not exists pgtap with schema extensions;

begin;

set local search_path = public, extensions, auth;

select plan(12);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('12000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'expense-owner@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Expense Owner"}', now(), now()),
  ('12000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'expense-member@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Expense Member"}', now(), now());

insert into public.groups (id, name, category, icon, created_by)
values (
  '22000000-0000-0000-0000-000000000001',
  'Expense Version Test',
  'Other',
  '👥',
  '12000000-0000-0000-0000-000000000001'
);
insert into public.group_members (group_id, user_id, role) values
  ('22000000-0000-0000-0000-000000000001', '12000000-0000-0000-0000-000000000001', 'owner'),
  ('22000000-0000-0000-0000-000000000001', '12000000-0000-0000-0000-000000000002', 'member');
insert into public.expenses (
  id, group_id, created_by, title, amount_paisa, paid_by, expense_date, category, split_mode, updated_at
) values (
  '32000000-0000-0000-0000-000000000001',
  '22000000-0000-0000-0000-000000000001',
  '12000000-0000-0000-0000-000000000001',
  'Initial version',
  1000,
  '12000000-0000-0000-0000-000000000001',
  current_date,
  'Food',
  'exact',
  '2020-01-01T00:00:00Z'
);
insert into public.expense_participants (expense_id, user_id, share_paisa) values
  ('32000000-0000-0000-0000-000000000001', '12000000-0000-0000-0000-000000000001', 500),
  ('32000000-0000-0000-0000-000000000001', '12000000-0000-0000-0000-000000000002', 500);

set local role authenticated;
select set_config('request.jwt.claim.sub', '12000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"12000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select lives_ok(
  $$select public.save_expense(
    '32000000-0000-0000-0000-000000000001',
    '22000000-0000-0000-0000-000000000001',
    'Latest version', 1000, '12000000-0000-0000-0000-000000000001', current_date,
    'Food', 'exact',
    '[{"personId":"12000000-0000-0000-0000-000000000001","amount":500},{"personId":"12000000-0000-0000-0000-000000000002","amount":500}]'::jsonb,
    '{}'::jsonb,
    'update',
    '2020-01-01T00:00:00Z'::timestamptz
  )$$,
  'update succeeds with the current expense version'
);
select is(
  (select title from public.expenses where id = '32000000-0000-0000-0000-000000000001'),
  'Latest version',
  'successful update persists its new values'
);
select throws_ok(
  $$select public.save_expense(
    '32000000-0000-0000-0000-000000000001',
    '22000000-0000-0000-0000-000000000001',
    'Stale overwrite', 1200, '12000000-0000-0000-0000-000000000001', current_date,
    'Food', 'exact',
    '[{"personId":"12000000-0000-0000-0000-000000000001","amount":600},{"personId":"12000000-0000-0000-0000-000000000002","amount":600}]'::jsonb,
    '{}'::jsonb,
    'update',
    '2020-01-01T00:00:00Z'::timestamptz
  )$$,
  'P0001',
  'Expense changed since it was loaded. Refresh and try again.',
  'stale version cannot overwrite a newer update'
);
select is(
  (select title from public.expenses where id = '32000000-0000-0000-0000-000000000001'),
  'Latest version',
  'stale update leaves the newer database values unchanged'
);

select lives_ok(
  $$select public.delete_expense('32000000-0000-0000-0000-000000000001')$$,
  'authorized expense deletion succeeds'
);
select throws_ok(
  $$select public.save_expense(
    '32000000-0000-0000-0000-000000000001',
    '22000000-0000-0000-0000-000000000001',
    'Recreated stale expense', 1000, '12000000-0000-0000-0000-000000000001', current_date,
    'Food', 'exact',
    '[{"personId":"12000000-0000-0000-0000-000000000001","amount":500},{"personId":"12000000-0000-0000-0000-000000000002","amount":500}]'::jsonb,
    '{}'::jsonb,
    'update',
    '2020-01-01T00:00:00Z'::timestamptz
  )$$,
  'P0001',
  'Expense not found',
  'update of a deleted expense fails instead of recreating it'
);
select is(
  (select count(*) from public.expenses where id = '32000000-0000-0000-0000-000000000001'),
  0::bigint,
  'failed stale update leaves the deleted expense absent'
);

select lives_ok(
  $$select public.save_expense(
    '32000000-0000-0000-0000-000000000002',
    '22000000-0000-0000-0000-000000000001',
    'New expense', 1000, '12000000-0000-0000-0000-000000000001', current_date,
    'Food', 'exact',
    '[{"personId":"12000000-0000-0000-0000-000000000001","amount":500},{"personId":"12000000-0000-0000-0000-000000000002","amount":500}]'::jsonb,
    '{}'::jsonb,
    'create',
    null::timestamptz
  )$$,
  'explicit create operation still inserts an expense'
);
select is(
  (select created_by from public.expenses where id = '32000000-0000-0000-0000-000000000002'),
  '12000000-0000-0000-0000-000000000001'::uuid,
  'created expense remains attributed to the authenticated user'
);
select lives_ok(
  $$select public.delete_expense('32000000-0000-0000-0000-000000000002')$$,
  'created expense can be deleted before its undo restore'
);
select lives_ok(
  $$select public.save_expense(
    '32000000-0000-0000-0000-000000000002',
    '22000000-0000-0000-0000-000000000001',
    'Restored expense', 1000, '12000000-0000-0000-0000-000000000001', current_date,
    'Food', 'exact',
    '[{"personId":"12000000-0000-0000-0000-000000000001","amount":500},{"personId":"12000000-0000-0000-0000-000000000002","amount":500}]'::jsonb,
    '{}'::jsonb,
    'restore',
    null::timestamptz
  )$$,
  'explicit restore operation preserves delete undo'
);
select is(
  (select title from public.expenses where id = '32000000-0000-0000-0000-000000000002'),
  'Restored expense',
  'restore recreates the deleted expense with its original ID'
);

select * from finish();
rollback;
