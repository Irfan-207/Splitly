create schema if not exists extensions;
create extension if not exists pgtap with schema extensions;

begin;

set local search_path = public, extensions, auth;

select plan(14);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('11000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'settlement-owner@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Settlement Owner"}', now(), now()),
  ('11000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'settlement-member@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Settlement Member"}', now(), now()),
  ('11000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'settlement-third@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Settlement Third"}', now(), now()),
  ('11000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'settlement-fourth@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Settlement Fourth"}', now(), now());

insert into public.groups (id, name, category, icon, created_by) values
  ('21000000-0000-0000-0000-000000000001', 'Edit Debt Test', 'Other', '👥', '11000000-0000-0000-0000-000000000001'),
  ('21000000-0000-0000-0000-000000000002', 'Delete Debt Test', 'Other', '👥', '11000000-0000-0000-0000-000000000001'),
  ('21000000-0000-0000-0000-000000000003', 'Zero Debt Test', 'Other', '👥', '11000000-0000-0000-0000-000000000001'),
  ('21000000-0000-0000-0000-000000000004', 'Partial Confirm Test', 'Other', '👥', '11000000-0000-0000-0000-000000000001'),
  ('21000000-0000-0000-0000-000000000005', 'Multi-party Debt Test', 'Other', '👥', '11000000-0000-0000-0000-000000000001');

insert into public.group_members (group_id, user_id, role)
select g.id, u.user_id,
  case when u.user_id = '11000000-0000-0000-0000-000000000001' then 'owner' else 'member' end
from (values
  ('21000000-0000-0000-0000-000000000001'::uuid),
  ('21000000-0000-0000-0000-000000000002'::uuid),
  ('21000000-0000-0000-0000-000000000003'::uuid),
  ('21000000-0000-0000-0000-000000000004'::uuid)
) as g(id)
cross join (values
  ('11000000-0000-0000-0000-000000000001'::uuid),
  ('11000000-0000-0000-0000-000000000002'::uuid)
) as u(user_id);
insert into public.group_members (group_id, user_id, role) values
  ('21000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000001', 'owner'),
  ('21000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000002', 'member'),
  ('21000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000003', 'member'),
  ('21000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000004', 'member');

insert into public.expenses (
  id, group_id, created_by, title, amount_paisa, paid_by, expense_date, category, split_mode
) values
  ('31000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 'Edit debt', 1000, '11000000-0000-0000-0000-000000000002', current_date, 'Other', 'exact'),
  ('31000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000001', 'Delete debt', 1000, '11000000-0000-0000-0000-000000000002', current_date, 'Other', 'exact'),
  ('31000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000001', 'Zero debt', 1000, '11000000-0000-0000-0000-000000000002', current_date, 'Other', 'exact'),
  ('31000000-0000-0000-0000-000000000004', '21000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000001', 'Partial payment', 1000, '11000000-0000-0000-0000-000000000002', current_date, 'Other', 'exact'),
  ('31000000-0000-0000-0000-000000000005', '21000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000001', 'Multi-party split', 1000, '11000000-0000-0000-0000-000000000001', current_date, 'Other', 'exact'),
  ('31000000-0000-0000-0000-000000000006', '21000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000003', 'Second multi-party split', 400, '11000000-0000-0000-0000-000000000003', current_date, 'Other', 'exact');

insert into public.expense_participants (expense_id, user_id, share_paisa) values
  ('31000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', 500),
  ('31000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000002', 500),
  ('31000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000001', 500),
  ('31000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000002', 500),
  ('31000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000001', 500),
  ('31000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000002', 500),
  ('31000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000001', 500),
  ('31000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000002', 500),
  ('31000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000001', 250),
  ('31000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000002', 250),
  ('31000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000003', 250),
  ('31000000-0000-0000-0000-000000000005', '11000000-0000-0000-0000-000000000004', 250),
  ('31000000-0000-0000-0000-000000000006', '11000000-0000-0000-0000-000000000004', 400);

insert into public.settlements (
  id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
) values
  ('51000000-0000-0000-0000-000000000001', '21000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000002', 400, 'Cash', current_date),
  ('51000000-0000-0000-0000-000000000002', '21000000-0000-0000-0000-000000000002', '11000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000002', 300, 'Cash', current_date),
  ('51000000-0000-0000-0000-000000000003', '21000000-0000-0000-0000-000000000003', '11000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000002', 200, 'Cash', current_date),
  ('51000000-0000-0000-0000-000000000004', '21000000-0000-0000-0000-000000000004', '11000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000001', '11000000-0000-0000-0000-000000000002', 100, 'Cash', current_date);

set local role authenticated;
select set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"11000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select public.save_expense(
  '31000000-0000-0000-0000-000000000001',
  '21000000-0000-0000-0000-000000000001',
  'Reduced debt', 400, '11000000-0000-0000-0000-000000000002', current_date,
  'Other', 'exact',
  '[{"personId":"11000000-0000-0000-0000-000000000001","amount":200},{"personId":"11000000-0000-0000-0000-000000000002","amount":200}]'::jsonb,
  '{}'::jsonb,
  'update',
  (select updated_at from public.expenses where id = '31000000-0000-0000-0000-000000000001')
);
select lives_ok(
  $$select public.delete_expense('31000000-0000-0000-0000-000000000002')$$,
  'expense deletion uses the balance-changing path'
);
select public.save_expense(
  '31000000-0000-0000-0000-000000000003',
  '21000000-0000-0000-0000-000000000003',
  'Debt removed by edit', 1000, '11000000-0000-0000-0000-000000000001', current_date,
  'Other', 'exact',
  '[{"personId":"11000000-0000-0000-0000-000000000001","amount":1000},{"personId":"11000000-0000-0000-0000-000000000002","amount":0}]'::jsonb,
  '{}'::jsonb,
  'update',
  (select updated_at from public.expenses where id = '31000000-0000-0000-0000-000000000003')
);
select public.save_expense(
  '31000000-0000-0000-0000-000000000004',
  '21000000-0000-0000-0000-000000000004',
  'Smaller debt', 400, '11000000-0000-0000-0000-000000000002', current_date,
  'Other', 'exact',
  '[{"personId":"11000000-0000-0000-0000-000000000001","amount":200},{"personId":"11000000-0000-0000-0000-000000000002","amount":200}]'::jsonb,
  '{}'::jsonb,
  'update',
  (select updated_at from public.expenses where id = '31000000-0000-0000-0000-000000000004')
);

select set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"11000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$select public.confirm_settlement('51000000-0000-0000-0000-000000000001')$$,
  'P0001',
  'Settlement amount exceeds the outstanding amount',
  'confirmation rejects a pending payment after an expense edit reduces the debt'
);
select is(
  (select status from public.settlements where id = '51000000-0000-0000-0000-000000000001'),
  'pending',
  'rejected confirmation leaves the historical pending row unchanged'
);
select throws_ok(
  $$select public.confirm_settlement('51000000-0000-0000-0000-000000000002')$$,
  'P0001',
  'Settlement direction does not match outstanding balances',
  'confirmation rejects a pending payment after its expense was deleted'
);
select is(
  (select status from public.settlements where id = '51000000-0000-0000-0000-000000000002'),
  'pending',
  'deleted-expense confirmation leaves the pending row for payer recovery'
);
select throws_ok(
  $$select public.confirm_settlement('51000000-0000-0000-0000-000000000003')$$,
  'P0001',
  'Settlement direction does not match outstanding balances',
  'confirmation rejects a pending payment after the debt disappears'
);
select lives_ok(
  $$select public.confirm_settlement('51000000-0000-0000-0000-000000000004')$$,
  'receiver can confirm a valid partial payment after the debt is edited'
);
select is(
  (select status from public.settlements where id = '51000000-0000-0000-0000-000000000004'),
  'confirmed',
  'valid partial confirmation changes only its own settlement state'
);
select is(
  (
    select coalesce(sum(amount), 0)
    from (
      select e.paid_by as user_id, e.amount_paisa::numeric as amount
      from public.expenses e where e.group_id = '21000000-0000-0000-0000-000000000004'
      union all
      select ep.user_id, -ep.share_paisa::numeric
      from public.expense_participants ep join public.expenses e on e.id = ep.expense_id
      where e.group_id = '21000000-0000-0000-0000-000000000004'
      union all
      select s.from_user_id, s.amount_paisa::numeric
      from public.settlements s where s.group_id = '21000000-0000-0000-0000-000000000004' and s.status = 'confirmed'
      union all
      select s.to_user_id, -s.amount_paisa::numeric
      from public.settlements s where s.group_id = '21000000-0000-0000-0000-000000000004' and s.status = 'confirmed'
    ) ledger
    where user_id = '11000000-0000-0000-0000-000000000001'
  ),
  -100::numeric,
  'confirmed partial payment reduces the edited debt by exactly its amount'
);
select set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"11000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$select public.delete_settlement('51000000-0000-0000-0000-000000000004')$$,
  'group admin can remove a confirmed settlement through the locked delete function'
);
select is(
  (
    select coalesce(sum(amount), 0)
    from (
      select e.paid_by as user_id, e.amount_paisa::numeric as amount
      from public.expenses e where e.group_id = '21000000-0000-0000-0000-000000000004'
      union all
      select ep.user_id, -ep.share_paisa::numeric
      from public.expense_participants ep join public.expenses e on e.id = ep.expense_id
      where e.group_id = '21000000-0000-0000-0000-000000000004'
      union all
      select s.from_user_id, s.amount_paisa::numeric
      from public.settlements s where s.group_id = '21000000-0000-0000-0000-000000000004' and s.status = 'confirmed'
      union all
      select s.to_user_id, -s.amount_paisa::numeric
      from public.settlements s where s.group_id = '21000000-0000-0000-0000-000000000004' and s.status = 'confirmed'
    ) ledger
    where user_id = '11000000-0000-0000-0000-000000000001'
  ),
  -200::numeric,
  'admin removal restores the original outstanding balance'
);

select set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"11000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.settlements (
    id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
  ) values (
    '51000000-0000-0000-0000-000000000005',
    '21000000-0000-0000-0000-000000000005',
    auth.uid(), auth.uid(), '11000000-0000-0000-0000-000000000003',
    150, 'Cash', current_date
  )$$,
  'one debtor can settle up to one creditor’s available balance'
);
select set_config('request.jwt.claim.sub', '11000000-0000-0000-0000-000000000004', true);
select set_config('request.jwt.claims', '{"sub":"11000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.settlements (
    id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
  ) values (
    '51000000-0000-0000-0000-000000000006',
    '21000000-0000-0000-0000-000000000005',
    auth.uid(), auth.uid(), '11000000-0000-0000-0000-000000000001',
    650, 'Cash', current_date
  )$$,
  'a second debtor can settle against a different creditor in the same group'
);
select is(
  (select count(*) from public.settlements
   where group_id = '21000000-0000-0000-0000-000000000005' and status = 'pending'),
  2::bigint,
  'multiple debtor-creditor reservations remain independent'
);

select * from finish();
rollback;
