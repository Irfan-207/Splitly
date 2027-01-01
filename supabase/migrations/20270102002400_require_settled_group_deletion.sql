begin;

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

drop policy if exists "Group creators delete their groups" on public.groups;
revoke delete on public.groups from public, anon, authenticated;
revoke all on function public.delete_group(uuid) from public, anon, authenticated;
grant execute on function public.delete_group(uuid) to authenticated;

commit;
