begin;

alter function if exists public.save_expense(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, jsonb)
  rename to save_expense_legacy;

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

revoke all on function public.save_expense_legacy(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, jsonb)
  from public, anon, authenticated;
revoke all on function public.save_expense(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, jsonb, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.save_expense(uuid, uuid, text, bigint, uuid, date, text, text, jsonb, jsonb, text, timestamptz)
  to authenticated;

commit;
