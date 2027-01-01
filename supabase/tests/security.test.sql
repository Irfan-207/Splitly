create schema if not exists extensions;
create extension if not exists pgtap with schema extensions;

begin;

set local search_path = public, extensions, auth;

select plan(39);

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'owner@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Owner One"}', now(), now()),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'member@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Member Two"}', now(), now()),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'outsider@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Outsider Three"}', now(), now()),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'invitee@test.invalid', '', now(), '{"provider":"email"}',
   '{"display_name":"Invitee Four"}', now(), now());

insert into public.groups (id, name, category, icon, created_by)
values ('20000000-0000-0000-0000-000000000001', 'Security Test Group', 'Trip', '✈️',
        '10000000-0000-0000-0000-000000000001');
insert into public.group_members (group_id, user_id, role) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'owner'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'member');
insert into public.friendships (id, requester_id, addressee_id, status) values
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000004', 'accepted'),
  ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000003', 'pending');
insert into public.expenses (
  id, group_id, created_by, title, amount_paisa, paid_by, expense_date, category, split_mode
) values (
  '30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001', 'Seed expense', 1000,
  '10000000-0000-0000-0000-000000000002', current_date, 'Food', 'exact'
);
insert into public.expense_participants (expense_id, user_id, share_paisa) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 500),
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 500);
insert into public.settlements (
  id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
) values (
  '50000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000002', 250, 'Cash', current_date
);
insert into public.invitations (id, group_id, invited_by, invitee_id, status)
values (
  '60000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001',
  '10000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004', 'pending'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);

select is(
  (select count(*) from public.group_members where group_id = '20000000-0000-0000-0000-000000000001'),
  2::bigint,
  'group member reads co-memberships without recursive RLS'
);
select is(
  (select display_name from public.profiles where id = '10000000-0000-0000-0000-000000000001'),
  'Owner One',
  'group co-members can read names'
);
select ok(
  not exists (
    select 1 from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'profiles'
      and column_name = 'email' and grantee = 'authenticated' and privilege_type = 'SELECT'
  ),
  'group co-members cannot read profile email addresses'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select is(
  (select count(*) from public.group_members where group_id = '20000000-0000-0000-0000-000000000001'),
  0::bigint,
  'non-member cannot enumerate group memberships'
);
select is(
  (select count(*) from public.groups where id = '20000000-0000-0000-0000-000000000001'),
  0::bigint,
  'non-member cannot read a private group'
);
select is(
  (select count(*) from public.invitations where id = '60000000-0000-0000-0000-000000000001'),
  0::bigint,
  'unrelated user cannot read an invitation'
);
select throws_ok(
  $$select public.create_group_invitation('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000004')$$,
  'P0001',
  'You must belong to this group to invite someone',
  'non-member cannot create a group invitation'
);
select throws_ok(
  $$select public.respond_group_invitation('60000000-0000-0000-0000-000000000001', true)$$,
  'P0001',
  'Invitation not found or already handled',
  'non-invitee cannot accept an invitation'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select public.create_group(
  'RPC owner group',
  'Trip',
  '✈️',
  array['10000000-0000-0000-0000-000000000004'::uuid]
);
select is(
  (
    select gm.role
    from public.group_members gm
    join public.groups g on g.id = gm.group_id
    where g.name = 'RPC owner group' and gm.user_id = auth.uid()
  ),
  'owner',
  'group creation assigns the creator the owner role'
);
select is(
  (
    select count(*)
    from public.group_members gm
    join public.groups g on g.id = gm.group_id
    where g.name = 'RPC owner group'
  ),
  2::bigint,
  'group creation adds only the selected accepted friend and creator'
);
select throws_ok(
  $$select public.create_group('Invalid friend group', 'Trip', '✈️', array['10000000-0000-0000-0000-000000000003'::uuid])$$,
  'P0001',
  'Selected group members must be accepted friends',
  'group creator cannot add a non-friend'
);
select throws_ok(
  $$insert into public.group_members (group_id, user_id, role) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 'member')$$,
  '42501',
  'permission denied for table group_members',
  'group owner cannot bypass the invitation workflow with a direct membership insert'
);

update public.friendships set status = 'accepted'
where id = '40000000-0000-0000-0000-000000000003';
select is(
  (select status from public.friendships where id = '40000000-0000-0000-0000-000000000003'),
  'pending',
  'requester cannot accept their own friend request'
);
select throws_ok(
  $$select public.respond_friend_request('40000000-0000-0000-0000-000000000003', true)$$,
  'P0001',
  'Friend request not found or already handled',
  'requester cannot accept through the response function'
);
select throws_ok(
  $$insert into public.friendships (requester_id, addressee_id, status) values (auth.uid(), '10000000-0000-0000-0000-000000000003', 'accepted')$$,
  '42501',
  'new row violates row-level security policy for table "friendships"',
  'friendship insertion cannot skip pending status'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
update public.friendships set status = 'accepted'
where id = '40000000-0000-0000-0000-000000000003';
select is(
  (select status from public.friendships where id = '40000000-0000-0000-0000-000000000003'),
  'accepted',
  'only the addressee can accept a pending friend request'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$select public.save_expense(
    '30000000-0000-0000-0000-000000000001',
    '20000000-0000-0000-0000-000000000001',
    'Unauthorized edit', 1000, '10000000-0000-0000-0000-000000000001', current_date,
    'Food', 'exact',
    '[{"personId":"10000000-0000-0000-0000-000000000001","amount":500},{"personId":"10000000-0000-0000-0000-000000000002","amount":500}]'::jsonb,
    '{}'::jsonb,
    'update',
    (select updated_at from public.expenses where id = '30000000-0000-0000-0000-000000000001')
  )$$,
  'P0001',
  'You are not allowed to edit this expense',
  'ordinary group member cannot edit another user expense'
);
select throws_ok(
  $$select public.delete_expense('30000000-0000-0000-0000-000000000001')$$,
  'P0001',
  'You are not allowed to delete this expense',
  'ordinary group member cannot delete another user expense'
);
select throws_ok(
  $$select public.save_expense(
    '30000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000001',
    'Unbalanced shares', 1000, '10000000-0000-0000-0000-000000000001', current_date,
    'Food', 'exact',
    '[{"personId":"10000000-0000-0000-0000-000000000001","amount":500},{"personId":"10000000-0000-0000-0000-000000000002","amount":499}]'::jsonb,
    '{}'::jsonb,
    'create',
    null::timestamptz
  )$$,
  'P0001',
  'Participant shares must equal the expense amount',
  'expense creation rejects participant shares below the total'
);
select throws_ok(
  $$select public.save_expense(
    '30000000-0000-0000-0000-000000000003',
    '20000000-0000-0000-0000-000000000001',
    'Invalid payer', 1000, '10000000-0000-0000-0000-000000000003', current_date,
    'Food', 'exact',
    '[{"personId":"10000000-0000-0000-0000-000000000002","amount":1000}]'::jsonb,
    '{}'::jsonb,
    'create',
    null::timestamptz
  )$$,
  'P0001',
  'The payer must be a member of the selected group',
  'expense creation rejects a payer outside the group'
);
select throws_ok(
  $$update public.expenses set title = 'Direct attack' where id = '30000000-0000-0000-0000-000000000001'$$,
  '42501',
  'permission denied for table expenses',
  'direct expense edits are unavailable outside the checked RPC'
);

select throws_ok(
  $$insert into public.settlements (
    id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
  ) values (
    '50000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000001',
    auth.uid(),
    '10000000-0000-0000-0000-000000000001',
    auth.uid(), 100, 'Cash', current_date
  )$$,
  '42501',
  'new row violates row-level security policy for table "settlements"',
  'receiver cannot create a settlement on behalf of the payer'
);
select throws_ok(
  $$update public.settlements
    set status = 'confirmed', confirmed_by = auth.uid(), confirmed_at = now()
    where id = '50000000-0000-0000-0000-000000000001'$$,
  '42501',
  'permission denied for table settlements',
  'receiver cannot bypass checked confirmation through direct table update'
);
select throws_ok(
  $$delete from public.settlements
    where id = '50000000-0000-0000-0000-000000000001'$$,
  '42501',
  'permission denied for table settlements',
  'receiver cannot bypass synchronized settlement deletion'
);
select is(
  (select status from public.settlements where id = '50000000-0000-0000-0000-000000000001'),
  'pending',
  'direct update leaves the pending settlement unchanged'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select throws_ok(
  $$select public.confirm_settlement('50000000-0000-0000-0000-000000000001')$$,
  'P0001',
  'Settlement not found or unavailable for confirmation',
  'payer cannot confirm their own settlement'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.settlements (
    id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
  ) values (
    '50000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000001',
    auth.uid(), auth.uid(), '10000000-0000-0000-0000-000000000002',
    100, 'Cash', current_date
  )$$,
  'group payer can create a pending settlement'
);
select throws_ok(
  $$insert into public.settlements (
    id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
  ) values (
    '50000000-0000-0000-0000-000000000006',
    '20000000-0000-0000-0000-000000000001',
    auth.uid(), auth.uid(), '10000000-0000-0000-0000-000000000002',
    151, 'Cash', current_date
  )$$,
  'P0001',
  'Settlement amount exceeds the outstanding amount',
  'payer cannot exceed the remaining amount after a partial pending settlement'
);
select lives_ok(
  $$insert into public.settlements (
    id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
  ) values (
    '50000000-0000-0000-0000-000000000004',
    '20000000-0000-0000-0000-000000000001',
    auth.uid(), auth.uid(), '10000000-0000-0000-0000-000000000002',
    150, 'Cash', current_date
  )$$,
  'payer can record a second partial settlement up to the exact remaining amount'
);
select is(
  (select sum(amount_paisa) from public.settlements
   where group_id = '20000000-0000-0000-0000-000000000001'
     and from_user_id = '10000000-0000-0000-0000-000000000001'
     and to_user_id = '10000000-0000-0000-0000-000000000002'
     and status = 'pending'),
  500::numeric,
  'multiple pending settlements cannot reserve more than the outstanding debt'
);
select throws_ok(
  $$insert into public.settlements (
    id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
  ) values (
    '50000000-0000-0000-0000-000000000003',
    '20000000-0000-0000-0000-000000000001',
    auth.uid(), auth.uid(), '10000000-0000-0000-0000-000000000003',
    100, 'Cash', current_date
  )$$,
  'P0001',
  'Both settlement participants must belong to the group',
  'payer cannot create a settlement to a non-member'
);
select lives_ok(
  $$select public.delete_settlement('50000000-0000-0000-0000-000000000002')$$,
  'payer can cancel a pending settlement through the locked delete function'
);
select lives_ok(
  $$select public.delete_settlement('50000000-0000-0000-0000-000000000004')$$,
  'payer can cancel a second pending settlement through the locked delete function'
);

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000004', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select public.respond_group_invitation('60000000-0000-0000-0000-000000000001', true);
select is(
  (select count(*) from public.group_members
   where group_id = '20000000-0000-0000-0000-000000000001'
     and user_id = '10000000-0000-0000-0000-000000000004'),
  1::bigint,
  'only invitee acceptance adds a group membership'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.settlements (
    id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
  ) values (
    '50000000-0000-0000-0000-000000000007',
    '20000000-0000-0000-0000-000000000001',
    auth.uid(), auth.uid(), '10000000-0000-0000-0000-000000000001',
    1, 'Cash', current_date
  )$$,
  'P0001',
  'Settlement direction does not match outstanding balances',
  'a group member cannot record a settlement in the wrong balance direction'
);
select public.confirm_settlement('50000000-0000-0000-0000-000000000001');
select is(
  (select status from public.settlements where id = '50000000-0000-0000-0000-000000000001'),
  'confirmed',
  'receiver can confirm the settlement'
);
select is(
  (select confirmed_by from public.settlements where id = '50000000-0000-0000-0000-000000000001'),
  '10000000-0000-0000-0000-000000000002'::uuid,
  'confirmation records the receiving user'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.settlements (
    id, group_id, created_by, from_user_id, to_user_id, amount_paisa, method, settled_on
  ) values (
    '50000000-0000-0000-0000-000000000005',
    '20000000-0000-0000-0000-000000000001',
    auth.uid(), auth.uid(), '10000000-0000-0000-0000-000000000002',
    250, 'Cash', current_date
  )$$,
  'payer can record the full remaining settlement amount'
);
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"10000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select public.confirm_settlement('50000000-0000-0000-0000-000000000005');
select is(
  (select status from public.settlements where id = '50000000-0000-0000-0000-000000000005'),
  'confirmed',
  'receiver can confirm a full settlement after partial settlement history'
);

select * from finish();
rollback;
