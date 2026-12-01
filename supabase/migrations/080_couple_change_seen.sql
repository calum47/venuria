-- Couple change notices (decided 1 Dec 2026): when a planner opens the Guests page or the 2D editor,
-- the couple's changes since their last look pop up. This stores, per planner, project and area,
-- when they last dismissed them. Applied to live Supabase on 1 Dec 2026.
create table public.couple_change_seen (
  user_id    uuid not null references auth.users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  area       text not null check (area in ('guests', 'seating')),
  seen_at    timestamptz not null default now(),
  primary key (user_id, project_id, area)
);
create index couple_change_seen_project_idx on public.couple_change_seen (project_id);
alter table public.couple_change_seen enable row level security;
create policy couple_change_seen_own on public.couple_change_seen for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and planner_can_view_project(project_id));
