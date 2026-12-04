-- 094: link a team vendor to a project by hand (Vendors > vendor page > "Add to a wedding").
-- Until now a vendor counted as "on" a project only through a payment, a timetable block or participant,
-- staff, or (rental companies) project_vendors. A new vendor with none of those could not be put on a wedding.
-- This table holds the explicit link; team_vendor_links() now includes it, so counts and lists pick it up.

create table if not exists public.project_team_vendors (
  project_id uuid not null references public.projects (id) on delete cascade,
  vendor_id  uuid not null references public.team_vendors (id) on delete cascade,
  added_by   uuid references auth.users (id) on delete set null default auth.uid(),
  added_at   timestamptz not null default now(),
  primary key (project_id, vendor_id)
);
create index if not exists project_team_vendors_vendor_id_idx on public.project_team_vendors (vendor_id);
create index if not exists project_team_vendors_added_by_idx on public.project_team_vendors (added_by);

alter table public.project_team_vendors enable row level security;

-- Planners with edit access to the project (planner_can_access_project), and only with their own team's vendors.
-- Unassigned planners on Public projects (view-only) see nothing here, like payments and documents.
create policy planner_view_project_team_vendors on public.project_team_vendors
  for select using (public.planner_can_access_project(project_id));
create policy planner_insert_project_team_vendors on public.project_team_vendors
  for insert with check (
    public.planner_can_access_project(project_id)
    and exists (select 1 from public.team_vendors tv where tv.id = vendor_id and tv.team_id = public.current_team_id())
  );
create policy planner_delete_project_team_vendors on public.project_team_vendors
  for delete using (public.planner_can_access_project(project_id));
create policy admin_manage_project_team_vendors on public.project_team_vendors
  for all using (public.is_admin()) with check (public.is_admin());

-- Same function as before, plus the explicit links (their added_at counts as the link date).
create or replace function public.team_vendor_links()
 returns table(vendor_id uuid, project_id uuid, linked_at timestamp with time zone)
 language sql
 stable
 set search_path to 'public'
as $function$
  with src as (
    select tv.id as vendor_id, pv.project_id, pv.added_at as added_at
      from team_vendors tv join project_vendors pv on pv.rental_company_id = tv.rental_company_id
    union all select vendor_id, project_id, added_at from project_team_vendors
    union all select vendor_id, project_id, null from project_payments where vendor_id is not null
    union all select vendor_id, project_id, null from timetable_blocks where vendor_id is not null
    union all select vendor_id, project_id, null from timetable_participants where vendor_id is not null
    union all select vendor_id, project_id, null from project_staff where vendor_id is not null
  )
  select s.vendor_id, s.project_id, coalesce(min(s.added_at), p.created_at) as linked_at
    from src s join projects p on p.id = s.project_id
   group by s.vendor_id, s.project_id, p.created_at;
$function$;
