-- Tasks (decisions set 1 Dec 2026, To Do Phase 37).
--
--   * Every task belongs to a project and is assigned to one team member.
--   * Members see only tasks assigned to them; Managers and Leads see every task on projects
--     they can see. Members create tasks only for themselves; Managers and Leads assign anyone.
--   * Updates are permanent notes with author and time (no edit, no delete).
--   * Tags: one optional team vendor and any number of team categories (migration 075).
--   * Statuses (fixed): new / in_progress / waiting_vendor / waiting_couple / done.

create table public.project_tasks (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references public.projects(id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 200),
  status      text not null default 'new' check (status in ('new', 'in_progress', 'waiting_vendor', 'waiting_couple', 'done')),
  assignee_id uuid not null references public.planners(id) on delete cascade,
  created_by  uuid references public.planners(id) on delete set null,
  vendor_id   uuid references public.team_vendors(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index project_tasks_project_idx on public.project_tasks (project_id);
create index project_tasks_assignee_idx on public.project_tasks (assignee_id);
create index project_tasks_vendor_idx on public.project_tasks (vendor_id);

create table public.project_task_categories (
  task_id     uuid not null references public.project_tasks(id) on delete cascade,
  category_id uuid not null references public.team_categories(id) on delete cascade,
  primary key (task_id, category_id)
);
create index project_task_categories_category_idx on public.project_task_categories (category_id);

create table public.project_task_updates (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.project_tasks(id) on delete cascade,
  author_id  uuid references public.planners(id) on delete set null,
  author_name text not null,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index project_task_updates_task_idx on public.project_task_updates (task_id, created_at);

-- ── Who can see / change a task ─────────────────────────────────────────────
create or replace function public.planner_can_see_task(tid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select is_admin() or exists (
    select 1
      from project_tasks t
      join planners me on me.user_id = auth.uid()
     where t.id = tid
       and planner_can_view_project(t.project_id)
       and (t.assignee_id = me.id or me.role in ('manager', 'lead'))
  );
$$;

-- Assignee: may update their own task. Manager/Lead: any task on a project they can edit.
create or replace function public.planner_can_edit_task(tid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select is_admin() or exists (
    select 1
      from project_tasks t
      join planners me on me.user_id = auth.uid()
     where t.id = tid
       and planner_can_view_project(t.project_id)
       and (t.assignee_id = me.id or (me.role in ('manager', 'lead') and planner_can_access_project(t.project_id)))
  );
$$;

-- Keeps tasks consistent whatever the client sends: assignee and vendor from the project's team,
-- Members only ever assign themselves, creator stamped on insert, updated_at maintained.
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
  if not exists (select 1 from planners where id = new.assignee_id and team_id = v_team) then
    raise exception 'The assignee must be in the project''s team' using errcode = '42501';
  end if;
  if new.vendor_id is not null and not exists (select 1 from team_vendors where id = new.vendor_id and team_id = v_team) then
    raise exception 'Vendor belongs to another team' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and new.project_id is distinct from old.project_id then
    raise exception 'A task cannot move to another project' using errcode = '42501';
  end if;

  if not is_admin() then
    select * into me from planners where user_id = auth.uid();
    if me.role not in ('manager', 'lead')
       and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id)
       and new.assignee_id <> me.id then
      raise exception 'Members can only assign tasks to themselves' using errcode = '42501';
    end if;
    if tg_op = 'INSERT' then
      new.created_by := me.id;
    end if;
  end if;
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger trg_project_tasks_guard
  before insert or update on public.project_tasks
  for each row execute function public.project_tasks_guard();

-- Tags must be the task's team's categories.
create or replace function public.project_task_categories_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from project_tasks t join projects p on p.id = t.project_id join team_categories c on c.team_id = p.team_id
     where t.id = new.task_id and c.id = new.category_id
  ) then
    raise exception 'Category belongs to another team' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger trg_project_task_categories_guard
  before insert or update on public.project_task_categories
  for each row execute function public.project_task_categories_guard();

-- Updates: author stamped from the signed-in planner, never from the client.
create or replace function public.project_task_updates_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  me planners;
begin
  select * into me from planners where user_id = auth.uid();
  if me.id is null and not is_admin() then
    raise exception 'Only planners can add updates' using errcode = '42501';
  end if;
  new.author_id := me.id;
  new.author_name := coalesce(me.name, 'Admin');
  new.created_at := now();
  return new;
end;
$$;

create trigger trg_project_task_updates_stamp
  before insert on public.project_task_updates
  for each row execute function public.project_task_updates_stamp();

revoke execute on function public.project_tasks_guard() from public, anon, authenticated;
revoke execute on function public.project_task_categories_guard() from public, anon, authenticated;
revoke execute on function public.project_task_updates_stamp() from public, anon, authenticated;
revoke execute on function public.planner_can_see_task(uuid) from public, anon;
revoke execute on function public.planner_can_edit_task(uuid) from public, anon;

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.project_tasks enable row level security;
alter table public.project_task_categories enable row level security;
alter table public.project_task_updates enable row level security;

create policy tasks_select on public.project_tasks
  for select to authenticated
  using (
    (select is_admin())
    or (planner_can_view_project(project_id)
        and (assignee_id = (select current_planner_id()) or (select current_planner_role()) in ('manager', 'lead')))
  );
-- Creating needs edit access to the project (Members also only for themselves: see the guard).
create policy tasks_insert on public.project_tasks
  for insert to authenticated
  with check ((select is_admin()) or planner_can_access_project(project_id));
create policy tasks_update on public.project_tasks
  for update to authenticated
  using (planner_can_edit_task(id))
  with check (
    (select is_admin())
    or assignee_id = (select current_planner_id())
    or ((select current_planner_role()) in ('manager', 'lead') and planner_can_access_project(project_id))
  );
-- Deleting: Managers/Leads with edit access, or a Member's own task they created.
create policy tasks_delete on public.project_tasks
  for delete to authenticated
  using (
    (select is_admin())
    or ((select current_planner_role()) in ('manager', 'lead') and planner_can_access_project(project_id))
    or (assignee_id = (select current_planner_id()) and created_by = (select current_planner_id()))
  );

create policy task_categories_select on public.project_task_categories
  for select to authenticated using (planner_can_see_task(task_id));
create policy task_categories_insert on public.project_task_categories
  for insert to authenticated with check (planner_can_edit_task(task_id));
create policy task_categories_delete on public.project_task_categories
  for delete to authenticated using (planner_can_edit_task(task_id));

-- Append-only: read and add, never edit or delete.
create policy task_updates_select on public.project_task_updates
  for select to authenticated using (planner_can_see_task(task_id));
create policy task_updates_insert on public.project_task_updates
  for insert to authenticated with check (planner_can_see_task(task_id));
