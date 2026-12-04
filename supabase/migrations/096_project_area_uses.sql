-- 096: which venue area is used for what on a project (Ceremony, Dinner, Lunch, Welcome).
-- Why: on the first visit to a project's Plan Editor the planner assigns the venue's areas to these uses; the editor then
-- opens the first use that has an area, labels the area tabs with their use, and the use sets the default capacity scene
-- (Welcome = standing, the others = seated). One row per project and use. room_id null = the planner left it blank on
-- purpose, so "any row exists" means the picker has been answered. An area hosts at most one use (Calum, 4 Dec 2026);
-- the app enforces that. A unique index would make swapping two areas fail inside a single upsert.
-- Every area of the venue stays available in the editor; this only labels them (no per-project area picking).

create table if not exists public.project_area_uses (
  project_id uuid not null references public.projects (id) on delete cascade,
  use        text not null check (use in ('ceremony', 'dinner', 'lunch', 'welcome')),
  room_id    uuid references public.rooms (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (project_id, use)
);
create index if not exists project_area_uses_room_id_idx on public.project_area_uses (room_id);
create index if not exists project_area_uses_updated_by_idx on public.project_area_uses (updated_by);

create trigger trg_project_area_uses_updated_at
  before update on public.project_area_uses
  for each row execute function public.update_updated_at();

alter table public.project_area_uses enable row level security;

-- Read: planners who can view the project (view-only ones see the tab labels too) and vendors added to it.
-- Write: planners with edit access only. The SELECT policy checks the project, not the new row, so insert … returning works.
create policy planner_view_project_area_uses on public.project_area_uses
  for select using (public.planner_can_view_project(project_id) or public.vendor_can_view_project(project_id));
create policy planner_insert_project_area_uses on public.project_area_uses
  for insert with check (public.planner_can_access_project(project_id));
create policy planner_update_project_area_uses on public.project_area_uses
  for update using (public.planner_can_access_project(project_id)) with check (public.planner_can_access_project(project_id));
create policy planner_delete_project_area_uses on public.project_area_uses
  for delete using (public.planner_can_access_project(project_id));
create policy admin_manage_project_area_uses on public.project_area_uses
  for all using (public.is_admin()) with check (public.is_admin());

-- The area must belong to the project's venue.
create or replace function public.project_area_uses_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.room_id is not null and not exists (
    select 1
      from projects p join rooms r on r.venue_id = p.venue_id
     where p.id = new.project_id and r.id = new.room_id
  ) then
    raise exception 'That area does not belong to this project''s venue' using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger trg_project_area_uses_guard
  before insert or update on public.project_area_uses
  for each row execute function public.project_area_uses_guard();

revoke execute on function public.project_area_uses_guard() from public, anon, authenticated;
