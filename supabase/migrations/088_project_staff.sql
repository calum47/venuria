-- 088: Staff on a project (Guest List > Staff tab).
-- Why: vendors' staff eat too. The planner lists them, tagged by vendor (a team vendor, as in the timetable),
-- with their dietary needs, so the caterer's headcount and diet count include them. No table or seat for now.
-- Same access as guests: team members who can view the project read, people who can edit write. Vendors get nothing.

create table public.project_staff (
  id                  uuid primary key default gen_random_uuid(),
  project_id          uuid not null references public.projects(id) on delete cascade,
  vendor_id           uuid references public.team_vendors(id) on delete set null,
  name                text not null check (char_length(btrim(name)) between 1 and 120),
  notes               text check (char_length(notes) <= 300),
  dietary             text check (char_length(dietary) <= 500),
  -- Same reading/correction columns as guests (077)
  diet_ai             text check (char_length(diet_ai) <= 300),
  diet_ai_source      text,
  diet_planner        text check (char_length(diet_planner) <= 300),
  diet_planner_source text,
  created_at          timestamptz not null default now()
);
create index project_staff_project_idx on public.project_staff (project_id);
create index project_staff_vendor_idx on public.project_staff (vendor_id);

alter table public.project_staff enable row level security;

create policy planner_view_project_staff on public.project_staff
  for select to authenticated using (public.planner_can_view_project(project_id));
create policy planner_insert_project_staff on public.project_staff
  for insert to authenticated with check (public.planner_can_access_project(project_id));
create policy planner_update_project_staff on public.project_staff
  for update to authenticated
  using (public.planner_can_access_project(project_id))
  with check (public.planner_can_access_project(project_id));
create policy planner_delete_project_staff on public.project_staff
  for delete to authenticated using (public.planner_can_access_project(project_id));
create policy admin_manage_project_staff on public.project_staff
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
