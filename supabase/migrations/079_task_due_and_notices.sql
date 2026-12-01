-- Tasks, second round (decisions set 1 Dec 2026 evening). Applied to live Supabase on 1 Dec 2026.
--
--   * due_date: optional "due by" day. created_at already exists and is now shown.
--   * assigned_at / assigned_by: when and by whom the current assignee got the task, so the
--     assignee can be told "X tasks have been assigned to you".
--   * task_seen: when each person last opened a task, for "assigned to you" / "updated" notices.
--   * assignee_id may become empty: when a planner account is deleted its tasks are kept with no
--     assignee (instead of being deleted with it) and Managers/Leads are told to reassign them.
--     The app still requires an assignee when a task is created or edited.

alter table public.project_tasks
  add column due_date date,
  add column assigned_at timestamptz not null default now(),
  add column assigned_by uuid references public.planners(id) on delete set null;
update public.project_tasks set assigned_at = created_at, assigned_by = created_by;

alter table public.project_tasks alter column assignee_id drop not null;
alter table public.project_tasks drop constraint project_tasks_assignee_id_fkey;
alter table public.project_tasks
  add constraint project_tasks_assignee_id_fkey foreign key (assignee_id) references public.planners(id) on delete set null;
create index project_tasks_assigned_by_idx on public.project_tasks (assigned_by);

create or replace function public.project_tasks_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team uuid;
  me planners;
begin
  select team_id into v_team from projects where id = new.project_id;
  if tg_op = 'INSERT' and new.assignee_id is null then
    raise exception 'A task needs an assignee' using errcode = 'check_violation';
  end if;
  if new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
     and not exists (select 1 from planners where id = new.assignee_id and team_id = v_team) then
    raise exception 'The assignee must be in the project''s team' using errcode = '42501';
  end if;
  if new.vendor_id is not null and not exists (select 1 from team_vendors where id = new.vendor_id and team_id = v_team) then
    raise exception 'Vendor belongs to another team' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.project_id is distinct from old.project_id then
    raise exception 'A task cannot move to another project' using errcode = '42501';
  end if;

  select * into me from planners where user_id = auth.uid();
  if not is_admin() and me.id is not null then
    if me.role not in ('manager', 'lead')
       and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
       and new.assignee_id is distinct from me.id then
      raise exception 'Members can only assign tasks to themselves' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'INSERT' then
    new.created_by := coalesce(me.id, new.created_by);
    new.assigned_at := now();
    new.assigned_by := me.id;
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if new.assignee_id is distinct from old.assignee_id then
      new.assigned_at := now();
      new.assigned_by := me.id;
    else
      new.assigned_at := old.assigned_at;
      new.assigned_by := old.assigned_by;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create table public.task_seen (
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.project_tasks(id) on delete cascade,
  seen_at timestamptz not null default now(),
  primary key (user_id, task_id)
);
create index task_seen_task_idx on public.task_seen (task_id);
alter table public.task_seen enable row level security;
create policy task_seen_own on public.task_seen
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and planner_can_see_task(task_id));
