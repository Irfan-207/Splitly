begin;

create or replace function public.validate_settlement_outstanding()
returns trigger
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
  if not exists (
    select 1 from public.group_members
    where group_id = new.group_id and user_id = new.from_user_id
  ) or not exists (
    select 1 from public.group_members
    where group_id = new.group_id and user_id = new.to_user_id
  ) then
    raise exception 'Both settlement participants must belong to the group';
  end if;

  perform 1 from public.groups where id = new.group_id for update;
  if not found then
    raise exception 'Settlement group not found';
  end if;

  if not exists (
    select 1 from public.group_members
    where group_id = new.group_id and user_id = new.from_user_id
  ) or not exists (
    select 1 from public.group_members
    where group_id = new.group_id and user_id = new.to_user_id
  ) then
    raise exception 'Both settlement participants must belong to the group';
  end if;

  with ledger as (
    select e.paid_by as user_id, e.amount_paisa::numeric as amount
    from public.expenses e
    where e.group_id = new.group_id
    union all
    select ep.user_id, -ep.share_paisa::numeric
    from public.expense_participants ep
    join public.expenses e on e.id = ep.expense_id
    where e.group_id = new.group_id
    union all
    select s.from_user_id, s.amount_paisa::numeric
    from public.settlements s
    where s.group_id = new.group_id and s.status = 'confirmed'
    union all
    select s.to_user_id, -s.amount_paisa::numeric
    from public.settlements s
    where s.group_id = new.group_id and s.status = 'confirmed'
  )
  select
    coalesce(sum(amount) filter (where user_id = new.from_user_id), 0),
    coalesce(sum(amount) filter (where user_id = new.to_user_id), 0)
  into from_balance, to_balance
  from ledger;

  if from_balance >= 0 or to_balance <= 0 then
    raise exception 'Settlement direction does not match outstanding balances';
  end if;

  select
    coalesce(sum(amount_paisa) filter (where from_user_id = new.from_user_id), 0),
    coalesce(sum(amount_paisa) filter (where to_user_id = new.to_user_id), 0)
  into pending_from, pending_to
  from public.settlements
  where group_id = new.group_id and status = 'pending';

  available_amount := least(-from_balance - pending_from, to_balance - pending_to);
  if available_amount <= 0 or new.amount_paisa::numeric > available_amount then
    raise exception 'Settlement amount exceeds the outstanding amount';
  end if;

  return new;
end;
$$;

drop trigger if exists settlements_validate_outstanding on public.settlements;
create trigger settlements_validate_outstanding
  before insert on public.settlements
  for each row execute procedure public.validate_settlement_outstanding();

revoke all on function public.validate_settlement_outstanding() from public, anon, authenticated;

commit;
