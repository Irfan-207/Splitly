begin;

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

revoke update on public.settlements from public, anon, authenticated;
revoke update (status, confirmed_by, confirmed_at) on public.settlements from public, anon, authenticated;
revoke delete on public.settlements from public, anon, authenticated;
revoke all on function public.delete_settlement(uuid) from public, anon, authenticated;
revoke all on function public.assert_settlement_amount_valid(uuid, uuid, uuid, bigint, uuid, boolean) from public, anon, authenticated;
revoke all on function public.validate_settlement_outstanding() from public, anon, authenticated;
grant execute on function public.delete_settlement(uuid) to authenticated;

commit;
