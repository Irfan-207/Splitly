create extension if not exists "pgcrypto";

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text,
  avatar_url text,
  currency text not null default 'BDT',
  created_at timestamptz not null default now()
);

create table if not exists friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references profiles(id) on delete cascade,
  addressee_id uuid not null references profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','blocked')),
  created_at timestamptz not null default now(),
  unique(requester_id, addressee_id)
);

create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Other',
  image_url text,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists group_members (
  group_id uuid not null references groups(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','admin','member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, profile_id)
);

create table if not exists expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references groups(id) on delete cascade,
  title text not null,
  amount_paisa bigint not null check (amount_paisa > 0),
  paid_by uuid not null references profiles(id),
  category text,
  notes text,
  receipt_url text,
  expense_date date not null default current_date,
  created_by uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists expense_participants (
  expense_id uuid not null references expenses(id) on delete cascade,
  profile_id uuid not null references profiles(id),
  share_paisa bigint not null check (share_paisa >= 0),
  primary key (expense_id, profile_id)
);

create table if not exists settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references groups(id) on delete set null,
  from_profile uuid not null references profiles(id),
  to_profile uuid not null references profiles(id),
  amount_paisa bigint not null check (amount_paisa > 0),
  method text not null,
  notes text,
  settled_at timestamptz not null default now()
);

create table if not exists invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  email text,
  token text unique not null,
  invited_by uuid not null references profiles(id),
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references profiles(id) on delete cascade,
  type text not null,
  content text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index on expenses(group_id, expense_date desc);
create index on expense_participants(profile_id);
create index on settlements(group_id, settled_at desc);
create index on notifications(profile_id, created_at desc);
create index on group_members(profile_id);

alter table profiles enable row level security;
alter table friendships enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table expenses enable row level security;
alter table expense_participants enable row level security;
alter table settlements enable row level security;
alter table invitations enable row level security;
alter table notifications enable row level security;

create policy "profiles read own" on profiles for select using (auth.uid() = id);
create policy "profiles update own" on profiles for update using (auth.uid() = id);
create policy "notifications own" on notifications for all using (auth.uid() = profile_id);
create policy "friendships participants" on friendships for all
  using (auth.uid() = requester_id or auth.uid() = addressee_id);
create policy "groups members" on groups for select
  using (exists (select 1 from group_members gm where gm.group_id = groups.id and gm.profile_id = auth.uid()));
create policy "group members visible" on group_members for select
  using (exists (select 1 from group_members gm where gm.group_id = group_members.group_id and gm.profile_id = auth.uid()));
create policy "group expenses" on expenses for all
  using (exists (select 1 from group_members gm where gm.group_id = expenses.group_id and gm.profile_id = auth.uid()));
create policy "expense participants" on expense_participants for all
  using (exists (
    select 1 from expenses e join group_members gm on gm.group_id = e.group_id
    where e.id = expense_participants.expense_id and gm.profile_id = auth.uid()
  ));
create policy "group settlements" on settlements for all
  using (auth.uid() = from_profile or auth.uid() = to_profile
    or exists (select 1 from group_members gm where gm.group_id = settlements.group_id and gm.profile_id = auth.uid()));
