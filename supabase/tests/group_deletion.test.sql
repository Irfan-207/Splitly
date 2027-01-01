create schema if not exists extensions;
create extension if not exists pgtap with schema extensions;

begin;

set local search_path = public, extensions, auth;

select plan(7);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('13000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'group-delete-owner@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Group Delete Owner"}', now(), now()),
  ('13000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'group-delete-member@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Group Delete Member"}', now(), now());

insert into public.groups (id, name, category, icon, created_by) values
  ('23000000-0000-0000-0000-000000000001', 'Pending Settlement Group', 'Other', '👥', '13000000-0000-0000-0000-000000000001'),
  ('23000000-0000-0000-0000-000000000002', 'Outstanding Group', 'Other', '👥', '13000000-0000-0000-0000-000000000001'),
  ('23000000-0000-0000-0000-000000000003', 'Settled Group', 'Other', '👥', '13000000-0000-0000-0000-000000000001');
insert into public.group_members (group_id, user_id, role)
select g.id, u.user_id,
  case when u.user_id = '13000000-0000-0000-0000-000000000001' then 'owner' else 'member' end
from (values
  ('23000000-0000-0000-0000-000000000001'::uuid),
  ('23000000-0000-0000-0000-000000000002'::uuid),
  ('23000000-0000-0000-0000-000000000003'::uuid)
) as g(id)
cross join (values
  ('13000000-0000-0000-0000-000000000001'::uuid),
  ('13000000-0000-0000-0000-000000000002'::uuid)
) as u(user_id);

insert into public.expenses (
  id, group_id, created_by, title, amount_paisa, paid_by, expense_date, category, split_mode
) values
  ('33000000-0000-0000-0000-000000000001', '23000000-0000-0000-0000-000000000001', '13000000-0000-0000-0000-000000000001', 'Pending debt', 1000, '13000000-0000-0000-0000-000000000001', current_date, 'Other', 'exact'),
  ('33000000-0000-0000-0000-000000000002', '23000000-0000-0000-0000-000000000002', '13000000-0000-0000-0000-000000000001', 'Outstanding debt', 1000, '13000000-0000-0000-0000-000000000001', current_date, 'Other', 'exact'),
  ('33000000-0000-0000-0000-000000000003', '23000000-0000-0000-0000-000000000003', '13000000-0000-0000-0000-000000000001', 'Settled debt', 1000, '13000000-0000-0000-0000-000000000001', current_date, 'Other', 'exact');
insert into public.expense_participants (expense_id, user_id, share_paisa) values
  ('33000000-0000-0000-0000-000000000001', '13000000-0000-0000-0000-000000000001', 500),
  ('33000000-0000-0000-0000-000000000001', '13000000-0000-0000-0000-000000000002', 500),
  ('33000000-0000-0000-0000-000000000002', '13000000-0000-0000-0000-000000000001', 500),
  ('33000000-0000-0000-0000-000000000002', '13000000-0000-0000-0000-000000000002', 500),
  ('33000000-0000-0000-0000-000000000003', '13000000-0000-0000-0000-000000000001', 500),
  ('33000000-0000-0000-0000-000000000003', '13000000-0000-0000-0000-000000000002', 500);

insert into public.settlements (
  id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on, status,
  confirmed_by, confirmed_at
) values
  ('53000000-0000-0000-0000-000000000001', '23000000-0000-0000-0000-000000000001',
   '13000000-0000-0000-0000-000000000002', '13000000-0000-0000-0000-000000000002',
   '13000000-0000-0000-0000-000000000001', 500, 'Cash', current_date, 'pending', null, null),
  ('53000000-0000-0000-0000-000000000002', '23000000-0000-0000-0000-000000000003',
   '13000000-0000-0000-0000-000000000002', '13000000-0000-0000-0000-000000000002',
   '13000000-0000-0000-0000-000000000001', 500, 'Cash', current_date, 'confirmed',
   '13000000-0000-0000-0000-000000000001', now());

set local role authenticated;
select set_config('request.jwt.claim.sub', '13000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"13000000-0000-0000-0000-000000000002","role":"authenticated"}', true);

select throws_ok(
  $$select public.delete_group('23000000-0000-0000-0000-000000000003')$$,
  'P0001',
  'You are not allowed to delete this group',
  'a non-owner group member cannot delete the group'
);
select ok(
  not has_table_privilege('authenticated', 'public.groups', 'DELETE'),
  'authenticated users cannot bypass delete_group with direct table deletion'
);

select set_config('request.jwt.claim.sub', '13000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"13000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select throws_ok(
  $$select public.delete_group('23000000-0000-0000-0000-000000000001')$$,
  'P0001',
  'Confirm or cancel pending settlements before deleting this group',
  'pending settlements prevent group deletion'
);
select throws_ok(
  $$select public.delete_group('23000000-0000-0000-0000-000000000002')$$,
  'P0001',
  'Settle all group balances before deleting this group',
  'outstanding balances prevent group deletion'
);
select lives_ok(
  $$select public.delete_group('23000000-0000-0000-0000-000000000003')$$,
  'a fully settled group can be deleted'
);
select is(
  (select count(*) from public.groups where id = '23000000-0000-0000-0000-000000000003'),
  0::bigint,
  'successful deletion removes the group'
);
select is(
  (select count(*) from public.expenses where group_id = '23000000-0000-0000-0000-000000000003'),
  0::bigint,
  'deleting a settled group cascades its expense history'
);

select * from finish();
rollback;
