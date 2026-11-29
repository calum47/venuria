-- 064: project assignees drive who sees and edits a project. HISTORY ONLY once applied live; do not re-run.
--
-- New rules (set by Calum, 29 Nov 2026):
--   * "Mine" = projects you are ASSIGNED to. Creating a project no longer makes it yours on its own.
--   * Public projects: every team member can see them (view-only unless assigned / Lead / Manager).
--   * Private projects: only assigned people see them. The one exception is the team Manager, who sees (and
--     can edit, to assign people) every project of the team.
--   * Leads keep edit access on Public projects, but no longer see other people's Private ones.
--   * Every project always has at least one assignee; a new project assigns its creator.
--
-- Order matters: backfill first, so no existing project is left without an assignee when the new rule starts.

-- 1. Backfill: a project with nobody assigned gets its creator.
insert into public.project_assignees (project_id, planner_id, assigned_by)
select pr.id, pr.planner_id, pr.planner_id
  from public.projects pr
 where not exists (select 1 from public.project_assignees pa where pa.project_id = pr.id);

-- 2. A new project assigns its creator (admins creating on someone's behalf assign that planner).
create or replace function public.projects_assign_creator()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  insert into public.project_assignees (project_id, planner_id, assigned_by)
  values (new.id, new.planner_id, new.planner_id)
  on conflict do nothing;
  return new;
end;
$function$;

drop trigger if exists trg_projects_assign_creator on public.projects;
create trigger trg_projects_assign_creator
  after insert on public.projects
  for each row execute function public.projects_assign_creator();

-- 3. A project can never be left without an assignee. AFTER ROW triggers run once the whole DELETE statement is
--    done, so removing several people at once is judged on what is left. Not enforced when the project itself is
--    being deleted (the cascade runs after the project row is gone) or when the planner row is gone (account
--    deleted). Only assignees still on the project's team count, so someone who left the team is not "assigned".
create or replace function public.project_assignees_keep_one()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if exists (select 1 from public.projects pr where pr.id = old.project_id)
     and exists (select 1 from public.planners pl where pl.id = old.planner_id)
     and not exists (
       select 1
         from public.project_assignees pa
         join public.projects pr on pr.id = pa.project_id
         join public.planners pl on pl.id = pa.planner_id
        where pa.project_id = old.project_id
          and pl.team_id = pr.team_id
     )
  then
    raise exception 'A project must always have at least one person assigned' using errcode = '23514';
  end if;
  return null;
end;
$function$;

drop trigger if exists trg_project_assignees_keep_one on public.project_assignees;
create trigger trg_project_assignees_keep_one
  after delete on public.project_assignees
  for each row execute function public.project_assignees_keep_one();

-- 4. Edit access: admin; or same team and (assigned | Manager | Lead on a Public project).
--    (Was: creator, assignee, or any Manager/Lead.) planner_can_view_project is unchanged:
--    edit access, or same team and Public.
create or replace function public.planner_can_access_project(pid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select
    is_admin()
    or exists (
      select 1
        from public.projects pr
        join public.planners me on me.user_id = auth.uid()
       where pr.id = pid
         and pr.team_id = me.team_id
         and (
           exists (select 1 from public.project_assignees pa where pa.project_id = pr.id and pa.planner_id = me.id)
           or me.role = 'manager'
           or (me.role = 'lead' and pr.visibility = 'public')
         )
    );
$function$;

-- 5. SELECT policy. The creator branch is only needed for INSERT ... RETURNING (the new row has no assignee yet at
--    that moment, and a STABLE function cannot see the row being inserted). It applies only while the project has no
--    assignee at all, which with rule 3 can only be that instant, so an unassigned creator gets no back door.
create or replace function public.project_has_assignees(pid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (select 1 from public.project_assignees where project_id = pid);
$function$;

drop policy if exists planner_read_accessible_projects on public.projects;
create policy planner_read_accessible_projects on public.projects
  for select
  using (
    public.planner_can_view_project(id)
    or (planner_id = public.current_planner_id() and not public.project_has_assignees(id))
  );

-- Execute grants (same pattern as 059): trigger functions need none; the helper is used by a policy.
revoke execute on function public.projects_assign_creator() from public, anon, authenticated;
revoke execute on function public.project_assignees_keep_one() from public, anon, authenticated;
revoke execute on function public.project_has_assignees(uuid) from public, anon;
grant execute on function public.project_has_assignees(uuid) to authenticated;
