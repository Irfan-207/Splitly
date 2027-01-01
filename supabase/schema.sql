create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username = lower(username)),
  display_name text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  category text not null default 'Other',
  icon text not null default '👥',
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  title text not null check (length(trim(title)) between 1 and 160),
  amount_paisa bigint not null check (amount_paisa between 1 and 9007199254740991),
  paid_by uuid not null references auth.users(id),
  expense_date date not null default current_date,
  category text not null default 'Other',
  split_mode text not null check (split_mode in ('equal', 'exact', 'percentage')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.expense_participants (
  expense_id uuid not null references public.expenses(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  share_paisa bigint not null check (share_paisa between 0 and 9007199254740991),
  percentage_bps integer check (percentage_bps between 0 and 10000),
  primary key (expense_id, user_id)
);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  from_user_id uuid not null references auth.users(id),
  to_user_id uuid not null references auth.users(id),
  amount_paisa bigint not null check (amount_paisa between 1 and 9007199254740991),
  method text not null,
  settled_on date not null default current_date,
  status text not null default 'pending',
  confirmed_by uuid references auth.users(id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  check (from_user_id <> to_user_id),
  constraint settlements_status_check check (status in ('pending', 'confirmed')),
  constraint settlements_confirmation_state_check check (
    (status = 'pending' and confirmed_by is null and confirmed_at is null)
    or (status = 'confirmed' and confirmed_by is not null and confirmed_by = to_user_id and confirmed_at is not null)
  )
);

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  invited_by uuid not null references auth.users(id) on delete cascade,
  invitee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (invited_by <> invitee_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('statement', 'group_invitation', 'system')),
  month text not null default '',
  title text not null,
  message text not null,
  invitation_id uuid references public.invitations(id) on delete cascade,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 4000),
  sent_at timestamptz not null default now()
);

do $$
declare
  constraint_name text;
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'full_name')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'display_name') then
    alter table public.profiles rename column full_name to display_name;
  end if;
  alter table public.profiles add column if not exists username text;
  alter table public.profiles add column if not exists display_name text;
  alter table public.profiles add column if not exists updated_at timestamptz not null default now();
  update public.profiles
  set display_name = coalesce(nullif(trim(display_name), ''), nullif(to_jsonb(profiles) ->> 'email', ''), 'Splitly user'),
      username = coalesce(nullif(lower(trim(username)), ''), 'user_' || replace(id::text, '-', ''))
  where display_name is null or trim(display_name) = '' or username is null or trim(username) = '';
  alter table public.profiles alter column display_name set not null;
  alter table public.profiles alter column username set not null;
  alter table public.profiles alter column updated_at set default now();

  if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and conname = 'profiles_username_check') then
    alter table public.profiles add constraint profiles_username_check check (username = lower(username));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.profiles'::regclass and conname = 'profiles_username_key') then
    alter table public.profiles add constraint profiles_username_key unique (username);
  end if;

  alter table public.groups add column if not exists icon text not null default '👥';
  update public.groups
  set icon = case category when 'Home' then '🏠' when 'Trip' then '✈️' else '👥' end
  where icon is null or icon = '';

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'group_members' and column_name = 'profile_id')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'group_members' and column_name = 'user_id') then
    alter table public.group_members rename column profile_id to user_id;
  end if;
  alter table public.group_members add column if not exists user_id uuid references auth.users(id) on delete cascade;
  alter table public.group_members add column if not exists role text not null default 'member';
  alter table public.group_members alter column user_id set not null;
  if not exists (select 1 from pg_constraint where conrelid = 'public.group_members'::regclass and conname = 'group_members_role_check') then
    alter table public.group_members add constraint group_members_role_check check (role in ('owner', 'member'));
  end if;
  update public.group_members gm
  set role = 'owner'
  from public.groups g
  where gm.group_id = g.id and gm.user_id = g.created_by and gm.role <> 'owner';
  alter table public.friendships add column if not exists updated_at timestamptz not null default now();

  for constraint_name in
    select conname from pg_constraint
    where conrelid = 'public.friendships'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.friendships drop constraint %I', constraint_name);
  end loop;
  update public.friendships set status = 'rejected' where status = 'blocked';
  alter table public.friendships add constraint friendships_status_check
    check (status in ('pending', 'accepted', 'rejected'));
  with duplicate_pairs as (
    select bool_or(status = 'accepted')
        or (
          bool_or(status = 'pending' and requester_id = least(requester_id, addressee_id))
          and bool_or(status = 'pending' and requester_id = greatest(requester_id, addressee_id))
        ) as accepted,
      (array_agg(id order by (status = 'accepted') desc, created_at desc, id))[1] as keep_id
    from public.friendships
    group by least(requester_id, addressee_id), greatest(requester_id, addressee_id)
    having count(*) > 1
  )
  update public.friendships relationship
  set status = case when duplicate_pairs.accepted then 'accepted' else relationship.status end
  from duplicate_pairs
  where relationship.id = duplicate_pairs.keep_id;
  with ranked_pairs as (
    select id, row_number() over (
      partition by least(requester_id, addressee_id), greatest(requester_id, addressee_id)
      order by (status = 'accepted') desc, created_at desc, id
    ) as pair_rank
    from public.friendships
  )
  delete from public.friendships relationship
  using ranked_pairs
  where relationship.id = ranked_pairs.id and ranked_pairs.pair_rank > 1;

  alter table public.expenses add column if not exists split_mode text not null default 'equal';
  alter table public.expenses add column if not exists updated_at timestamptz not null default now();
  update public.expenses set category = 'Other' where category is null or trim(category) = '';
  alter table public.expenses alter column category set not null;
  alter table public.expenses alter column category set default 'Other';
  if not exists (select 1 from pg_constraint where conrelid = 'public.expenses'::regclass and conname = 'expenses_split_mode_check') then
    alter table public.expenses add constraint expenses_split_mode_check check (split_mode in ('equal', 'exact', 'percentage'));
  end if;
  if not exists (
    select 1 from pg_constraint where conrelid = 'public.expenses'::regclass
      and position('9007199254740991' in pg_get_constraintdef(oid)) > 0
  ) then
    alter table public.expenses add constraint expenses_amount_paisa_safe_check
      check (amount_paisa between 1 and 9007199254740991);
  end if;
  alter table public.expense_participants add column if not exists percentage_bps integer;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'expense_participants' and column_name = 'profile_id')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'expense_participants' and column_name = 'user_id') then
    alter table public.expense_participants rename column profile_id to user_id;
  end if;
  alter table public.expense_participants add column if not exists user_id uuid references auth.users(id);
  alter table public.expense_participants alter column user_id set not null;
  if not exists (
    select 1 from pg_constraint where conrelid = 'public.expense_participants'::regclass
      and position('9007199254740991' in pg_get_constraintdef(oid)) > 0
  ) then
    alter table public.expense_participants add constraint expense_participants_share_paisa_safe_check
      check (share_paisa between 0 and 9007199254740991);
  end if;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'settlements' and column_name = 'from_profile')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'settlements' and column_name = 'from_user_id') then
    alter table public.settlements rename column from_profile to from_user_id;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'settlements' and column_name = 'to_profile')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'settlements' and column_name = 'to_user_id') then
    alter table public.settlements rename column to_profile to to_user_id;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'settlements' and column_name = 'settled_at')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'settlements' and column_name = 'settled_on') then
    alter table public.settlements rename column settled_at to settled_on;
  end if;
  alter table public.settlements add column if not exists from_user_id uuid references auth.users(id);
  alter table public.settlements add column if not exists to_user_id uuid references auth.users(id);
  alter table public.settlements add column if not exists created_by uuid references auth.users(id);
  alter table public.settlements add column if not exists settled_on date not null default current_date;
  alter table public.settlements add column if not exists status text not null default 'confirmed';
  alter table public.settlements add column if not exists confirmed_by uuid references auth.users(id);
  alter table public.settlements add column if not exists confirmed_at timestamptz;
  alter table public.settlements alter column settled_on drop default;
  alter table public.settlements alter column settled_on type date using settled_on::date;
  alter table public.settlements alter column settled_on set default current_date;
  update public.settlements set created_by = from_user_id where created_by is null;
  alter table public.settlements alter column created_by set not null;
  update public.settlements
  set status = case when status = 'pending' then 'pending' else 'confirmed' end,
      confirmed_by = case when status = 'pending' then null else coalesce(confirmed_by, to_user_id) end,
      confirmed_at = case when status = 'pending' then null else coalesce(confirmed_at, created_at, now()) end;
  alter table public.settlements alter column status set default 'pending';
  alter table public.settlements alter column status set not null;
  if not exists (select 1 from pg_constraint where conrelid = 'public.settlements'::regclass and conname = 'settlements_status_check') then
    alter table public.settlements add constraint settlements_status_check check (status in ('pending', 'confirmed'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.settlements'::regclass and conname = 'settlements_confirmation_state_check') then
    alter table public.settlements add constraint settlements_confirmation_state_check check (
      (status = 'pending' and confirmed_by is null and confirmed_at is null)
      or (status = 'confirmed' and confirmed_by is not null and confirmed_by = to_user_id and confirmed_at is not null)
    );
  end if;
  if not exists (
    select 1 from pg_constraint where conrelid = 'public.settlements'::regclass
      and position('9007199254740991' in pg_get_constraintdef(oid)) > 0
  ) then
    alter table public.settlements add constraint settlements_amount_paisa_safe_check
      check (amount_paisa between 1 and 9007199254740991);
  end if;
  update public.settlements s
  set group_id = matching.group_id
  from (
    select settlement.id, (array_agg(distinct payer_group.group_id))[1] as group_id
    from public.settlements settlement
    join public.group_members payer_group on payer_group.user_id = settlement.from_user_id
    join public.group_members recipient_group
      on recipient_group.group_id = payer_group.group_id and recipient_group.user_id = settlement.to_user_id
    where settlement.group_id is null
    group by settlement.id
    having count(distinct payer_group.group_id) = 1
  ) matching
  where s.id = matching.id and s.group_id is null;

  alter table public.invitations add column if not exists invitee_id uuid references auth.users(id) on delete cascade;
  alter table public.invitations add column if not exists responded_at timestamptz;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'invitations' and column_name = 'token') then
    alter table public.invitations alter column token drop not null;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'invitations' and column_name = 'email')
    and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'email') then
    execute 'update public.invitations i set invitee_id = p.id from public.profiles p where i.invitee_id is null and lower(p.email) = lower(i.email)';
  end if;
  update public.invitations set status = 'declined' where status is null or status not in ('pending', 'accepted', 'declined');
  alter table public.invitations alter column status set default 'pending';
  alter table public.invitations alter column status set not null;
  if not exists (select 1 from pg_constraint where conrelid = 'public.invitations'::regclass and conname = 'invitations_status_check') then
    alter table public.invitations add constraint invitations_status_check check (status in ('pending', 'accepted', 'declined'));
  end if;
  with ranked_pending as (
    select id, row_number() over (
      partition by group_id, invitee_id order by created_at desc, id
    ) as invitation_rank
    from public.invitations
    where status = 'pending' and invitee_id is not null
  )
  update public.invitations invitation
  set status = 'declined', responded_at = coalesce(invitation.responded_at, now())
  from ranked_pending
  where invitation.id = ranked_pending.id and ranked_pending.invitation_rank > 1;

  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'profile_id')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'recipient_id') then
    alter table public.notifications rename column profile_id to recipient_id;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'type')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'kind') then
    alter table public.notifications rename column type to kind;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'content')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'message') then
    alter table public.notifications rename column content to message;
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'read')
    and not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'notifications' and column_name = 'is_read') then
    alter table public.notifications rename column read to is_read;
  end if;
  alter table public.notifications add column if not exists recipient_id uuid references auth.users(id) on delete cascade;
  alter table public.notifications add column if not exists kind text not null default 'system';
  alter table public.notifications add column if not exists month text not null default '';
  alter table public.notifications add column if not exists title text not null default 'Notification';
  alter table public.notifications add column if not exists message text not null default '';
  alter table public.notifications add column if not exists invitation_id uuid references public.invitations(id) on delete cascade;
  alter table public.notifications add column if not exists is_read boolean not null default false;
  update public.notifications set kind = 'system' where kind not in ('statement', 'group_invitation', 'system');
  update public.notifications set kind = 'system' where kind = 'statement' and month = '';
  with ranked_statements as (
    select id, row_number() over (
      partition by recipient_id, month order by created_at desc, id
    ) as statement_rank
    from public.notifications where kind = 'statement'
  )
  update public.notifications notification
  set kind = 'system'
  from ranked_statements
  where notification.id = ranked_statements.id and ranked_statements.statement_rank > 1;
  with ranked_invitation_notifications as (
    select id, row_number() over (
      partition by invitation_id order by created_at desc, id
    ) as notification_rank
    from public.notifications where invitation_id is not null
  )
  update public.notifications notification
  set invitation_id = null
  from ranked_invitation_notifications
  where notification.id = ranked_invitation_notifications.id
    and ranked_invitation_notifications.notification_rank > 1;
  if not exists (select 1 from pg_constraint where conrelid = 'public.notifications'::regclass and conname = 'notifications_kind_check') then
    alter table public.notifications add constraint notifications_kind_check check (kind in ('statement', 'group_invitation', 'system'));
  end if;
end;
$$;

create unique index if not exists friendships_unique_pair
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists expenses_group_date_idx on public.expenses(group_id, expense_date desc);
create index if not exists settlements_group_date_idx on public.settlements(group_id, settled_on desc);
create unique index if not exists invitations_one_pending_per_user
  on public.invitations(group_id, invitee_id) where status = 'pending' and invitee_id is not null;
create unique index if not exists notifications_one_statement_per_month
  on public.notifications(recipient_id, month) where kind = 'statement';
create unique index if not exists notifications_one_per_invitation
  on public.notifications(invitation_id) where invitation_id is not null;
create index if not exists notifications_recipient_date_idx on public.notifications(recipient_id, created_at desc);
create index if not exists chat_messages_group_sent_idx on public.chat_messages(group_id, sent_at);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  base_username text;
  safe_display_name text;
begin
  safe_display_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(new.email, 'user'), '@', 1));
  base_username := lower(regexp_replace(coalesce(new.raw_user_meta_data ->> 'username', split_part(coalesce(new.email, 'user'), '@', 1)), '[^a-zA-Z0-9_]', '', 'g'));
  if length(base_username) < 3 then
    base_username := 'user';
  end if;

  insert into public.profiles (id, username, display_name)
  values (new.id, base_username || '_' || replace(new.id::text, '-', ''), safe_display_name)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

insert into public.profiles (id, username, display_name)
select u.id,
  lower(regexp_replace(coalesce(nullif(u.raw_user_meta_data ->> 'username', ''), split_part(coalesce(u.email, 'user'), '@', 1)), '[^a-zA-Z0-9_]', '', 'g'))
    || '_' || replace(u.id::text, '-', ''),
  coalesce(nullif(trim(u.raw_user_meta_data ->> 'display_name'), ''), nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(trim(u.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(u.email, 'user'), '@', 1))
from auth.users u
on conflict (id) do nothing;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
  for each row execute procedure public.touch_updated_at();
drop trigger if exists friendships_touch_updated_at on public.friendships;
create trigger friendships_touch_updated_at before update on public.friendships
  for each row execute procedure public.touch_updated_at();
drop trigger if exists expenses_touch_updated_at on public.expenses;
create trigger expenses_touch_updated_at before update on public.expenses
  for each row execute procedure public.touch_updated_at();

create or replace function public.is_group_member(target_group uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and exists (
    select 1 from public.group_members
    where group_id = target_group and user_id = auth.uid()
  );
$$;

create or replace function public.is_group_owner(target_group uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and exists (
    select 1 from public.groups
    where id = target_group and created_by = auth.uid()
  );
$$;

create or replace function public.is_group_admin(target_group uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
set row_security = off
as $$
  select auth.uid() is not null and exists (
    select 1 from public.group_members
    where group_id = target_group and user_id = auth.uid() and role = 'owner'
  );
$$;

drop function if exists public.create_group(text, text, text);

create or replace function public.create_group(
  p_name text,
  p_category text,
  p_icon text,
  p_member_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_group_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  if length(trim(p_name)) not between 1 and 100 then
    raise exception 'Group name must be between 1 and 100 characters';
  end if;
  if exists (
    select 1
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as selected(member_id)
    where selected.member_id is null
      or selected.member_id = auth.uid()
      or not exists (
        select 1 from public.friendships f
        where f.status = 'accepted'
          and (
            (f.requester_id = auth.uid() and f.addressee_id = selected.member_id)
            or (f.addressee_id = auth.uid() and f.requester_id = selected.member_id)
          )
      )
  ) then
    raise exception 'Selected group members must be accepted friends';
  end if;

  insert into public.groups (name, category, icon, created_by)
  values (trim(p_name), coalesce(nullif(trim(p_category), ''), 'Other'), coalesce(nullif(p_icon, ''), '👥'), auth.uid())
  returning id into new_group_id;
  insert into public.group_members (group_id, user_id, role)
  values (new_group_id, auth.uid(), 'owner');
  insert into public.group_members (group_id, user_id, role)
  select new_group_id, selected.member_id, 'member'
  from (
    select distinct member_id
    from unnest(coalesce(p_member_ids, '{}'::uuid[])) as selected(member_id)
  ) selected;
  return new_group_id;
end;
$$;

alter function if exists public.save_expense(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, jsonb)
  rename to save_expense_legacy;

create or replace function public.save_expense_legacy(
  p_expense_id uuid,
  p_group_id uuid,
  p_title text,
  p_amount_paisa bigint,
  p_paid_by uuid,
  p_expense_date date,
  p_category text,
  p_split_mode text,
  p_shares jsonb,
  p_percentages jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_expense public.expenses%rowtype;
  participant jsonb;
  participant_id uuid;
  participant_amount bigint;
  participant_percentage integer;
  share_index bigint;
  remainder_rank bigint;
  leftover_paisa numeric;
  share_remainder numeric;
  expected_amount numeric;
  total_share bigint := 0;
  participant_count integer := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  if not exists (select 1 from public.group_members where group_id = p_group_id and user_id = auth.uid()) then
    raise exception 'You must be a group member to create an expense';
  end if;
  if not exists (select 1 from public.group_members where group_id = p_group_id and user_id = p_paid_by) then
    raise exception 'The payer must be a member of the selected group';
  end if;
  perform 1 from public.groups where id = p_group_id for update;
  if not found then
    raise exception 'You must be a group member to create an expense';
  end if;
  if p_title is null or length(trim(p_title)) not between 1 and 160
    or p_amount_paisa is null or p_amount_paisa not between 1 and 9007199254740991 then
    raise exception 'Enter a description and a positive expense amount';
  end if;
  if p_split_mode is null or p_split_mode not in ('equal', 'exact', 'percentage')
    or jsonb_typeof(p_shares) is distinct from 'array' then
    raise exception 'Select at least one participant and a valid split method';
  end if;
  if jsonb_array_length(p_shares) = 0 then
    raise exception 'Select at least one participant and a valid split method';
  end if;
  participant_count := jsonb_array_length(p_shares);
  if (select count(distinct value ->> 'personId') from jsonb_array_elements(p_shares)) <> participant_count then
    raise exception 'A participant can only be included once';
  end if;

  if p_split_mode = 'percentage' then
    if jsonb_typeof(p_percentages) is distinct from 'object' then
      raise exception 'Enter percentages for each selected participant';
    end if;
    if (select count(*) from jsonb_object_keys(p_percentages)) <> participant_count or exists (
      select 1 from jsonb_each_text(p_percentages)
      where value !~ '^[0-9]{1,3}(\.[0-9]{1,2})?$'
        or (value ~ '^[0-9]{1,3}(\.[0-9]{1,2})?$' and value::numeric > 100)
    ) then
      raise exception 'Enter a percentage between 0 and 100 with at most 2 decimals for each participant';
    end if;
    if (select coalesce(sum(round(value::numeric * 100)), 0) from jsonb_each_text(p_percentages)) <> 10000 then
      raise exception 'Participant percentages must add up to 100';
    end if;
    select p_amount_paisa - sum(floor(
      p_amount_paisa::numeric * round((p_percentages ->> (share.value ->> 'personId'))::numeric * 100) / 10000
    ))
    into leftover_paisa
    from jsonb_array_elements(p_shares) as share(value);
  end if;

  if p_expense_id is not null then
    select * into current_expense from public.expenses where id = p_expense_id for update;
    if found then
      if current_expense.created_by <> auth.uid()
        and not public.is_group_admin(current_expense.group_id) then
        raise exception 'You are not allowed to edit this expense';
      end if;
      if current_expense.group_id is distinct from p_group_id then
        raise exception 'An expense cannot be moved to another group';
      end if;
    end if;
  end if;

  for participant, share_index in
    select value, ordinality from jsonb_array_elements(p_shares) with ordinality as shares(value, ordinality)
  loop
    participant_id := (participant ->> 'personId')::uuid;
    participant_amount := (participant ->> 'amount')::bigint;
    if participant_amount not between 0 and 9007199254740991 or not exists (
      select 1 from public.group_members where group_id = p_group_id and user_id = participant_id
    ) then
      raise exception 'Every participant must be a group member with a non-negative share';
    end if;
    total_share := total_share + participant_amount;

    if p_split_mode = 'equal' then
      expected_amount := floor(p_amount_paisa::numeric / participant_count)
        + case when share_index <= mod(p_amount_paisa, participant_count) then 1 else 0 end;
      if participant_amount <> expected_amount then
        raise exception 'Equal shares must distribute remaining paisa in participant order';
      end if;
    elsif p_split_mode = 'percentage' then
      participant_percentage := round((p_percentages ->> participant_id::text)::numeric * 100)::integer;
      share_remainder := mod(p_amount_paisa::numeric * participant_percentage, 10000);
      select count(*) into remainder_rank
      from jsonb_array_elements(p_shares) with ordinality as other_shares(value, ordinality)
      where mod(
        p_amount_paisa::numeric * round((p_percentages ->> (other_shares.value ->> 'personId'))::numeric * 100),
        10000
      ) > share_remainder
      or (
        mod(
          p_amount_paisa::numeric * round((p_percentages ->> (other_shares.value ->> 'personId'))::numeric * 100),
          10000
        ) = share_remainder and other_shares.ordinality < share_index
      );
      expected_amount := floor(p_amount_paisa::numeric * participant_percentage / 10000)
        + case when remainder_rank < leftover_paisa then 1 else 0 end;
      if participant_amount <> expected_amount then
        raise exception 'Percentage shares must match the selected percentages and paisa rounding';
      end if;
    end if;
  end loop;

  if total_share <> p_amount_paisa then
    raise exception 'Participant shares must equal the expense amount';
  end if;
  if p_expense_id is null or not exists (select 1 from public.expenses where id = p_expense_id) then
    p_expense_id := coalesce(p_expense_id, gen_random_uuid());
    insert into public.expenses (id, group_id, created_by, title, amount_paisa, paid_by, expense_date, category, split_mode)
    values (p_expense_id, p_group_id, auth.uid(), trim(p_title), p_amount_paisa, p_paid_by, p_expense_date, coalesce(nullif(trim(p_category), ''), 'Other'), p_split_mode);
  else
    update public.expenses
    set group_id = p_group_id, title = trim(p_title), amount_paisa = p_amount_paisa,
        paid_by = p_paid_by, expense_date = p_expense_date,
        category = coalesce(nullif(trim(p_category), ''), 'Other'), split_mode = p_split_mode
    where id = p_expense_id;
  end if;

  delete from public.expense_participants ep where ep.expense_id = p_expense_id;
  for participant in select value from jsonb_array_elements(p_shares)
  loop
    participant_id := (participant ->> 'personId')::uuid;
    participant_amount := (participant ->> 'amount')::bigint;
    participant_percentage := case
      when p_percentages ? participant_id::text then round((p_percentages ->> participant_id::text)::numeric * 100)::integer
      else null
    end;
    insert into public.expense_participants (expense_id, user_id, share_paisa, percentage_bps)
    values (p_expense_id, participant_id, participant_amount, participant_percentage);
  end loop;

  return p_expense_id;
end;
$$;

create or replace function public.save_expense(
  p_expense_id uuid,
  p_group_id uuid,
  p_title text,
  p_amount_paisa bigint,
  p_paid_by uuid,
  p_expense_date date,
  p_category text,
  p_split_mode text,
  p_shares jsonb,
  p_percentages jsonb,
  p_operation text,
  p_expected_updated_at timestamptz
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_expense public.expenses%rowtype;
  saved_expense_id uuid;
  saved_updated_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  if p_operation is null or p_operation not in ('create', 'update', 'restore') then
    raise exception 'Invalid expense operation';
  end if;
  if not exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = auth.uid()
  ) then
    raise exception 'You must be a group member to save an expense';
  end if;
  if not exists (
    select 1 from public.group_members
    where group_id = p_group_id and user_id = p_paid_by
  ) then
    raise exception 'The payer must be a member of the selected group';
  end if;
  perform 1 from public.groups where id = p_group_id for update;
  if not found then
    raise exception 'You must be a group member to save an expense';
  end if;

  if p_operation = 'update' then
    if p_expense_id is null or p_expected_updated_at is null then
      raise exception 'An expense ID and version are required to update an expense';
    end if;
    select * into current_expense
    from public.expenses
    where id = p_expense_id
    for update;
    if not found then
      raise exception 'Expense not found';
    end if;
    if current_expense.created_by <> auth.uid()
      and not public.is_group_admin(current_expense.group_id) then
      raise exception 'You are not allowed to edit this expense';
    end if;
    if current_expense.group_id is distinct from p_group_id then
      raise exception 'An expense cannot be moved to another group';
    end if;
    if current_expense.updated_at is distinct from p_expected_updated_at then
      raise exception 'Expense changed since it was loaded. Refresh and try again.';
    end if;
  elsif p_expected_updated_at is not null then
    raise exception 'A version is not allowed when creating or restoring an expense';
  elsif p_operation = 'restore' and p_expense_id is null then
    raise exception 'An expense ID is required to restore an expense';
  end if;

  if p_operation in ('create', 'restore') and p_expense_id is not null and exists (
    select 1 from public.expenses where id = p_expense_id
  ) then
    raise exception 'Expense ID already exists';
  end if;

  saved_expense_id := public.save_expense_legacy(
    p_expense_id, p_group_id, p_title, p_amount_paisa, p_paid_by, p_expense_date,
    p_category, p_split_mode, p_shares, p_percentages
  );
  select updated_at into saved_updated_at
  from public.expenses
  where id = saved_expense_id;
  return jsonb_build_object('id', saved_expense_id, 'updated_at', saved_updated_at);
end;
$$;

create or replace function public.delete_expense(p_expense_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  expense_group uuid;
  expense_creator uuid;
  locked_group uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  select group_id, created_by into expense_group, expense_creator
  from public.expenses where id = p_expense_id;
  if not found then
    raise exception 'Expense not found';
  end if;
  if expense_creator <> auth.uid() and not public.is_group_admin(expense_group) then
    raise exception 'You are not allowed to delete this expense';
  end if;

  perform 1 from public.groups where id = expense_group for update;
  if not found then
    raise exception 'Expense not found';
  end if;
  locked_group := expense_group;

  select group_id, created_by into expense_group, expense_creator
  from public.expenses where id = p_expense_id for update;
  if not found or expense_group is distinct from locked_group then
    raise exception 'Expense not found';
  end if;
  if expense_creator <> auth.uid() and not public.is_group_admin(expense_group) then
    raise exception 'You are not allowed to delete this expense';
  end if;
  delete from public.expenses where id = p_expense_id;
end;
$$;

create or replace function public.delete_group(p_group_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  group_creator uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;

  select created_by into group_creator
  from public.groups
  where id = p_group_id
  for update;
  if not found then
    raise exception 'Group not found';
  end if;
  if group_creator <> auth.uid() or not public.is_group_admin(p_group_id) then
    raise exception 'You are not allowed to delete this group';
  end if;
  if exists (
    select 1 from public.settlements
    where group_id = p_group_id and status = 'pending'
  ) then
    raise exception 'Confirm or cancel pending settlements before deleting this group';
  end if;

  if exists (
    with ledger as (
      select e.paid_by as user_id, e.amount_paisa::numeric as amount
      from public.expenses e
      where e.group_id = p_group_id
      union all
      select ep.user_id, -ep.share_paisa::numeric
      from public.expense_participants ep
      join public.expenses e on e.id = ep.expense_id
      where e.group_id = p_group_id
      union all
      select s.from_user_id, s.amount_paisa::numeric
      from public.settlements s
      where s.group_id = p_group_id and s.status = 'confirmed'
      union all
      select s.to_user_id, -s.amount_paisa::numeric
      from public.settlements s
      where s.group_id = p_group_id and s.status = 'confirmed'
    )
    select 1 from ledger
    group by user_id
    having sum(amount) <> 0
  ) then
    raise exception 'Settle all group balances before deleting this group';
  end if;

  delete from public.groups where id = p_group_id;
end;
$$;

create or replace function public.assert_settlement_amount_valid(
  p_group_id uuid,
  p_from_user_id uuid,
  p_to_user_id uuid,
  p_amount_paisa bigint,
  p_exclude_settlement_id uuid,
  p_require_membership boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
declare
  from_balance numeric;
  to_balance numeric;
  pending_from numeric;
  pending_to numeric;
  available_amount numeric;
begin
  perform 1 from public.groups where id = p_group_id for update;
  if not found then
    raise exception 'Settlement group not found';
  end if;

  if p_require_membership and (
    not exists (
      select 1 from public.group_members
      where group_id = p_group_id and user_id = p_from_user_id
    ) or not exists (
      select 1 from public.group_members
      where group_id = p_group_id and user_id = p_to_user_id
    )
  ) then
    raise exception 'Both settlement participants must belong to the group';
  end if;

  with ledger as (
    select e.paid_by as user_id, e.amount_paisa::numeric as amount
    from public.expenses e
    where e.group_id = p_group_id
    union all
    select ep.user_id, -ep.share_paisa::numeric
    from public.expense_participants ep
    join public.expenses e on e.id = ep.expense_id
    where e.group_id = p_group_id
    union all
    select s.from_user_id, s.amount_paisa::numeric
    from public.settlements s
    where s.group_id = p_group_id and s.status = 'confirmed'
    union all
    select s.to_user_id, -s.amount_paisa::numeric
    from public.settlements s
    where s.group_id = p_group_id and s.status = 'confirmed'
  )
  select
    coalesce(sum(amount) filter (where user_id = p_from_user_id), 0),
    coalesce(sum(amount) filter (where user_id = p_to_user_id), 0)
  into from_balance, to_balance
  from ledger;

  if from_balance >= 0 or to_balance <= 0 then
    raise exception 'Settlement direction does not match outstanding balances';
  end if;

  select
    coalesce(sum(amount_paisa) filter (where from_user_id = p_from_user_id), 0),
    coalesce(sum(amount_paisa) filter (where to_user_id = p_to_user_id), 0)
  into pending_from, pending_to
  from public.settlements
  where group_id = p_group_id
    and status = 'pending'
    and (p_exclude_settlement_id is null or id <> p_exclude_settlement_id);

  available_amount := least(-from_balance - pending_from, to_balance - pending_to);
  if available_amount <= 0 or p_amount_paisa::numeric > available_amount then
    raise exception 'Settlement amount exceeds the outstanding amount';
  end if;
end;
$$;

create or replace function public.confirm_settlement(p_settlement_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  settlement_rec public.settlements%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  select * into settlement_rec
  from public.settlements
  where id = p_settlement_id;
  if not found or settlement_rec.to_user_id <> auth.uid() or settlement_rec.status <> 'pending' then
    raise exception 'Settlement not found or unavailable for confirmation';
  end if;

  perform 1 from public.groups where id = settlement_rec.group_id for update;
  if not found then
    raise exception 'Settlement not found or unavailable for confirmation';
  end if;

  select * into settlement_rec
  from public.settlements
  where id = p_settlement_id
  for update;
  if not found or settlement_rec.to_user_id <> auth.uid() or settlement_rec.status <> 'pending' then
    raise exception 'Settlement not found or unavailable for confirmation';
  end if;

  perform public.assert_settlement_amount_valid(
    settlement_rec.group_id,
    settlement_rec.from_user_id,
    settlement_rec.to_user_id,
    settlement_rec.amount_paisa,
    settlement_rec.id,
    false
  );

  update public.settlements
  set status = 'confirmed', confirmed_by = auth.uid(), confirmed_at = now()
  where id = p_settlement_id;
end;
$$;

create or replace function public.delete_settlement(p_settlement_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  settlement_rec public.settlements%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;

  select * into settlement_rec
  from public.settlements
  where id = p_settlement_id;
  if not found then
    raise exception 'Settlement not found or unavailable for deletion';
  end if;
  if not (
    (settlement_rec.created_by = auth.uid() and settlement_rec.status = 'pending')
    or public.is_group_admin(settlement_rec.group_id)
  ) then
    raise exception 'You are not allowed to delete this settlement';
  end if;

  perform 1 from public.groups where id = settlement_rec.group_id for update;
  if not found then
    raise exception 'Settlement not found or unavailable for deletion';
  end if;

  select * into settlement_rec
  from public.settlements
  where id = p_settlement_id
  for update;
  if not found then
    raise exception 'Settlement not found or unavailable for deletion';
  end if;
  if not (
    (settlement_rec.created_by = auth.uid() and settlement_rec.status = 'pending')
    or public.is_group_admin(settlement_rec.group_id)
  ) then
    raise exception 'You are not allowed to delete this settlement';
  end if;

  delete from public.settlements where id = p_settlement_id;
end;
$$;

create or replace function public.validate_settlement_outstanding()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
set row_security = off
as $$
begin
  if not exists (
    select 1 from public.group_members
    where group_id = new.group_id and user_id = new.from_user_id
  ) or not exists (
    select 1 from public.group_members
    where group_id = new.group_id and user_id = new.to_user_id
  ) then
    raise exception 'Both settlement participants must belong to the group';
  end if;

  perform public.assert_settlement_amount_valid(
    new.group_id, new.from_user_id, new.to_user_id, new.amount_paisa, null, true
  );
  return new;
end;
$$;

drop trigger if exists settlements_validate_outstanding on public.settlements;
create trigger settlements_validate_outstanding
  before insert on public.settlements
  for each row execute procedure public.validate_settlement_outstanding();

create or replace function public.send_friend_request(p_target_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_id uuid;
  existing public.friendships%rowtype;
begin
  if auth.uid() is null or p_target_user = auth.uid() then
    raise exception 'Choose another user';
  end if;
  select * into existing from public.friendships
  where (requester_id = auth.uid() and addressee_id = p_target_user)
     or (requester_id = p_target_user and addressee_id = auth.uid())
  for update;
  if found then
    if existing.status = 'accepted' then
      return existing.id;
    end if;
    if existing.status = 'pending' then
      raise exception 'A friend request is already pending';
    end if;
    update public.friendships
    set requester_id = auth.uid(), addressee_id = p_target_user, status = 'pending'
    where id = existing.id returning id into request_id;
    return request_id;
  end if;
  insert into public.friendships (requester_id, addressee_id)
  values (auth.uid(), p_target_user)
  returning id into request_id;
  return request_id;
end;
$$;

create or replace function public.respond_friend_request(p_request_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication is required';
  end if;
  update public.friendships
  set status = case when p_accept then 'accepted' else 'rejected' end
  where id = p_request_id and addressee_id = auth.uid() and status = 'pending';
  if not found then
    raise exception 'Friend request not found or already handled';
  end if;
end;
$$;

create or replace function public.create_group_invitation(p_group_id uuid, p_invitee_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  invite_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.group_members where group_id = p_group_id and user_id = auth.uid()
  ) then
    raise exception 'You must belong to this group to invite someone';
  end if;
  if p_invitee_id = auth.uid() or not exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester_id = auth.uid() and addressee_id = p_invitee_id)
        or (requester_id = p_invitee_id and addressee_id = auth.uid()))
  ) then
    raise exception 'Group invitations can only be sent to accepted friends';
  end if;
  if exists (select 1 from public.group_members where group_id = p_group_id and user_id = p_invitee_id) then
    raise exception 'This user is already a group member';
  end if;

  insert into public.invitations (group_id, invited_by, invitee_id)
  values (p_group_id, auth.uid(), p_invitee_id)
  returning id into invite_id;

  insert into public.notifications (recipient_id, kind, month, title, message, invitation_id)
  select p_invitee_id, 'group_invitation', '', 'Group invitation',
    'You were invited to join ' || g.name, invite_id
  from public.groups g where g.id = p_group_id;
  return invite_id;
end;
$$;

create or replace function public.respond_group_invitation(p_invitation_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  invite public.invitations%rowtype;
begin
  select * into invite from public.invitations
  where id = p_invitation_id and invitee_id = auth.uid() and status = 'pending'
  for update;
  if not found then
    raise exception 'Invitation not found or already handled';
  end if;

  update public.invitations
  set status = case when p_accept then 'accepted' else 'declined' end,
      responded_at = now()
  where id = p_invitation_id;
  update public.notifications set is_read = true
  where notifications.invitation_id = p_invitation_id and recipient_id = auth.uid();

  if p_accept then
    insert into public.group_members (group_id, user_id, role)
    values (invite.group_id, auth.uid(), 'member')
    on conflict (group_id, user_id) do nothing;
  end if;
end;
$$;

create or replace function public.search_profiles(p_search_text text)
returns table (id uuid, username text, display_name text, avatar_url text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.id, p.username, p.display_name, p.avatar_url
  from public.profiles p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and length(trim(p_search_text)) >= 2
    and (p.username ilike '%' || trim(p_search_text) || '%' or p.display_name ilike '%' || trim(p_search_text) || '%')
  order by p.username
  limit 20;
$$;

create or replace function public.ensure_statement_notification(p_month text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or p_month !~ '^[0-9]{4}-[0-9]{2}$' then
    raise exception 'A signed-in user and valid statement month are required';
  end if;
  insert into public.notifications (recipient_id, kind, month, title, message)
  values (auth.uid(), 'statement', p_month, 'Monthly statement ready',
    'Your monthly expense insights and financial statement are available.')
  on conflict (recipient_id, month) where kind = 'statement' do nothing;
end;
$$;

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.friendships enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_participants enable row level security;
alter table public.settlements enable row level security;
alter table public.invitations enable row level security;
alter table public.notifications enable row level security;
alter table public.chat_messages enable row level security;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any (array[
        'profiles', 'groups', 'group_members', 'friendships', 'expenses',
        'expense_participants', 'settlements', 'invitations', 'notifications',
        'chat_messages'
      ])
  loop
    execute format(
      'drop policy %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end;
$$;

create policy "Profiles are visible to self, friends, and group members"
  on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.friendships f
      where f.status in ('pending', 'accepted')
        and ((f.requester_id = auth.uid() and f.addressee_id = profiles.id)
          or (f.addressee_id = auth.uid() and f.requester_id = profiles.id))
    )
    or exists (
      select 1 from public.group_members mine
      join public.group_members theirs on theirs.group_id = mine.group_id
      where mine.user_id = auth.uid() and theirs.user_id = profiles.id
    )
  );
create policy "Users create their own profile"
  on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy "Users update their own profile"
  on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "Group creators delete their groups" on public.groups;

create policy "Members read their groups"
  on public.groups for select to authenticated
  using (
    public.is_group_member(id)
    or exists (select 1 from public.invitations i where i.group_id = groups.id and i.invitee_id = auth.uid() and i.status = 'pending')
  );
create policy "Users create groups as themselves"
  on public.groups for insert to authenticated
  with check (created_by = auth.uid());
create policy "Group creators update their groups"
  on public.groups for update to authenticated
  using (created_by = auth.uid() and public.is_group_admin(id))
  with check (created_by = auth.uid() and public.is_group_admin(id));
create policy "Members read group memberships"
  on public.group_members for select to authenticated using (public.is_group_member(group_id));
create policy "Group admins add members with accepted invitations"
  on public.group_members for insert to authenticated
  with check (
    public.is_group_admin(group_id)
    and role = 'member'
    and exists (
      select 1 from public.invitations i
      where i.group_id = group_members.group_id
        and i.invitee_id = group_members.user_id
        and i.status = 'accepted'
    )
  );
create policy "Group admins update other member roles"
  on public.group_members for update to authenticated
  using (public.is_group_admin(group_id) and user_id <> auth.uid())
  with check (public.is_group_admin(group_id) and user_id <> auth.uid() and role in ('owner', 'member'));
create policy "Group admins remove other members"
  on public.group_members for delete to authenticated
  using (public.is_group_admin(group_id) and user_id <> auth.uid());

create policy "Users read their friend relationships"
  on public.friendships for select to authenticated using (requester_id = auth.uid() or addressee_id = auth.uid());
create policy "Users send pending friend requests"
  on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and addressee_id <> auth.uid() and status = 'pending');
create policy "Only addressees can accept or reject pending requests"
  on public.friendships for update to authenticated
  using (addressee_id = auth.uid() and status = 'pending')
  with check (addressee_id = auth.uid() and status in ('accepted', 'rejected'));

create policy "Group members read expenses"
  on public.expenses for select to authenticated using (public.is_group_member(group_id));
create policy "Members create expenses as themselves"
  on public.expenses for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_group_member(group_id)
    and exists (
      select 1 from public.group_members gm
      where gm.group_id = expenses.group_id and gm.user_id = expenses.paid_by
    )
  );
create policy "Creators or group admins update expenses"
  on public.expenses for update to authenticated
  using (
    public.is_group_member(group_id)
    and (created_by = auth.uid() or public.is_group_admin(group_id))
  )
  with check (
    public.is_group_member(group_id)
    and (created_by = auth.uid() or public.is_group_admin(group_id))
  );
create policy "Creators or group admins delete expenses"
  on public.expenses for delete to authenticated
  using (created_by = auth.uid() or public.is_group_admin(group_id));

create policy "Group members read expense participants"
  on public.expense_participants for select to authenticated
  using (exists (select 1 from public.expenses e where e.id = expense_id and public.is_group_member(e.group_id)));

create policy "Group members read settlements"
  on public.settlements for select to authenticated using (public.is_group_member(group_id));
create policy "Group members create settlements"
  on public.settlements for insert to authenticated
  with check (
    created_by = auth.uid()
    and from_user_id = auth.uid()
    and public.is_group_member(group_id)
    and status = 'pending'
    and confirmed_by is null
    and confirmed_at is null
    and exists (select 1 from public.group_members gm where gm.group_id = settlements.group_id and gm.user_id = settlements.from_user_id)
    and exists (select 1 from public.group_members gm where gm.group_id = settlements.group_id and gm.user_id = settlements.to_user_id)
  );
create policy "Only receivers confirm pending settlements"
  on public.settlements for update to authenticated
  using (to_user_id = auth.uid() and status = 'pending')
  with check (
    to_user_id = auth.uid()
    and status = 'confirmed'
    and confirmed_by = auth.uid()
    and confirmed_at is not null
  );
create policy "Payers delete pending settlements and admins delete group settlements"
  on public.settlements for delete to authenticated
  using ((created_by = auth.uid() and status = 'pending') or public.is_group_admin(group_id));

create policy "Invitation participants can read invitations"
  on public.invitations for select to authenticated
  using (invited_by = auth.uid() or invitee_id = auth.uid());
create policy "Group members invite accepted friends"
  on public.invitations for insert to authenticated
  with check (
    invited_by = auth.uid()
    and status = 'pending'
    and invitee_id <> auth.uid()
    and public.is_group_member(group_id)
    and not exists (
      select 1 from public.group_members gm
      where gm.group_id = invitations.group_id and gm.user_id = invitations.invitee_id
    )
    and exists (
      select 1 from public.friendships f
      where f.status in ('pending', 'accepted')
        and (
          (f.requester_id = auth.uid() and f.addressee_id = invitations.invitee_id)
          or (f.addressee_id = auth.uid() and f.requester_id = invitations.invitee_id)
        )
    )
  );
create policy "Only invitees respond to pending invitations"
  on public.invitations for update to authenticated
  using (invitee_id = auth.uid() and status = 'pending')
  with check (invitee_id = auth.uid() and status in ('accepted', 'declined') and responded_at is not null);
create policy "Inviters or admins delete pending invitations"
  on public.invitations for delete to authenticated
  using ((invited_by = auth.uid() and status = 'pending') or public.is_group_admin(group_id));

create policy "Users read their notifications"
  on public.notifications for select to authenticated using (recipient_id = auth.uid());
create policy "Users update their notifications"
  on public.notifications for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

create policy "Group members read group messages"
  on public.chat_messages for select to authenticated using (public.is_group_member(group_id));
create policy "Members create messages as themselves"
  on public.chat_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_group_member(group_id));
create policy "Senders delete their own messages"
  on public.chat_messages for delete to authenticated using (sender_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-photos',
  'profile-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read their own profile photos" on storage.objects;
create policy "Users read their own profile photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users upload their own profile photos" on storage.objects;
create policy "Users upload their own profile photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Users update their own profile photos" on storage.objects;
create policy "Users update their own profile photos"
  on storage.objects for update to authenticated
  using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);

revoke all on public.profiles, public.groups, public.group_members, public.friendships,
  public.expenses, public.expense_participants, public.settlements, public.invitations,
  public.notifications, public.chat_messages from public, anon, authenticated;
do $$
declare
  restricted_column record;
begin
  for restricted_column in
    select table_name, column_name from information_schema.columns
    where table_schema = 'public'
      and table_name = any (array[
        'profiles', 'groups', 'group_members', 'friendships', 'expenses',
        'expense_participants', 'settlements', 'invitations', 'notifications',
        'chat_messages'
      ])
  loop
    execute format(
      'revoke all privileges (%I) on table public.%I from public, anon, authenticated',
      restricted_column.column_name,
      restricted_column.table_name
    );
  end loop;
end;
$$;
grant select (id, username, display_name, avatar_url) on public.profiles to authenticated;
grant update (display_name, username, avatar_url) on public.profiles to authenticated;
grant select on public.groups to authenticated;
grant update (name, category, icon) on public.groups to authenticated;
grant select on public.group_members to authenticated;
grant select, insert (requester_id, addressee_id, status), update (status) on public.friendships to authenticated;
grant select on public.expenses to authenticated;
grant select on public.expense_participants to authenticated;
grant select, insert on public.settlements to authenticated;
grant select (id, group_id, invited_by, invitee_id, status, created_at) on public.invitations to authenticated;
grant select, update (is_read) on public.notifications to authenticated;
grant select, insert, delete on public.chat_messages to authenticated;

revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.create_group(text, text, text, uuid[]) from public, anon, authenticated;
revoke all on function public.is_group_member(uuid) from public, anon, authenticated;
revoke all on function public.is_group_owner(uuid) from public, anon, authenticated;
revoke all on function public.is_group_admin(uuid) from public, anon, authenticated;
revoke all on function public.save_expense_legacy(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.save_expense(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, jsonb, text, timestamptz) from public, anon, authenticated;
revoke all on function public.delete_expense(uuid) from public, anon, authenticated;
revoke all on function public.delete_group(uuid) from public, anon, authenticated;
revoke all on function public.confirm_settlement(uuid) from public, anon, authenticated;
revoke all on function public.delete_settlement(uuid) from public, anon, authenticated;
revoke all on function public.assert_settlement_amount_valid(uuid, uuid, uuid, bigint, uuid, boolean) from public, anon, authenticated;
revoke all on function public.validate_settlement_outstanding() from public, anon, authenticated;
revoke all on function public.send_friend_request(uuid) from public, anon, authenticated;
revoke all on function public.respond_friend_request(uuid, boolean) from public, anon, authenticated;
revoke all on function public.create_group_invitation(uuid, uuid) from public, anon, authenticated;
revoke all on function public.respond_group_invitation(uuid, boolean) from public, anon, authenticated;
revoke all on function public.search_profiles(text) from public, anon, authenticated;
revoke all on function public.ensure_statement_notification(text) from public, anon, authenticated;
grant execute on function public.is_group_member(uuid) to authenticated;
grant execute on function public.is_group_owner(uuid) to authenticated;
grant execute on function public.is_group_admin(uuid) to authenticated;
grant execute on function public.create_group(text, text, text, uuid[]) to authenticated;
grant execute on function public.save_expense(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, jsonb, text, timestamptz) to authenticated;
grant execute on function public.delete_expense(uuid) to authenticated;
grant execute on function public.delete_group(uuid) to authenticated;
grant execute on function public.confirm_settlement(uuid) to authenticated;
grant execute on function public.delete_settlement(uuid) to authenticated;
grant execute on function public.send_friend_request(uuid) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.create_group_invitation(uuid, uuid) to authenticated;
grant execute on function public.respond_group_invitation(uuid, boolean) to authenticated;
grant execute on function public.search_profiles(text) to authenticated;
grant execute on function public.ensure_statement_notification(text) to authenticated;
