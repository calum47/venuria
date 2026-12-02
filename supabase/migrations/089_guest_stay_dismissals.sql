-- 089: remembers hotel suggestions the planner said "no" to.
-- Why: a guest whose partner or parent/kid has a hotel booked is offered the same stay. Denying it must stick,
-- so the suggestion does not come back. A row = one denied stay (hotel + first and last night) for one guest.

create table public.guest_stay_dismissals (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  guest_id   uuid not null,
  hotel      text not null check (char_length(btrim(hotel)) between 1 and 120),
  from_night date not null,
  to_night   date not null check (to_night >= from_night),
  created_at timestamptz not null default now(),
  unique (guest_id, hotel, from_night, to_night),
  foreign key (guest_id, project_id) references public.guests (id, project_id) on delete cascade
);
create index guest_stay_dismissals_project_idx on public.guest_stay_dismissals (project_id);

alter table public.guest_stay_dismissals enable row level security;

create policy planner_view_guest_stay_dismissals on public.guest_stay_dismissals
  for select to authenticated using (public.planner_can_view_project(project_id));
create policy planner_insert_guest_stay_dismissals on public.guest_stay_dismissals
  for insert to authenticated with check (public.planner_can_access_project(project_id));
create policy planner_delete_guest_stay_dismissals on public.guest_stay_dismissals
  for delete to authenticated using (public.planner_can_access_project(project_id));
create policy admin_manage_guest_stay_dismissals on public.guest_stay_dismissals
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
