-- 086: people in a timetable activity (decided 2 Dec 2026).
--
-- A timetable block with one or more participants is an "activity" (e.g. Dinner 20:00-23:00). Each participant is a
-- team vendor, a guest (mainly the Bride and Groom) or a member of the planner's own team, and either takes part for the
-- whole activity (full_activity) or between their own start_min and end_min. The run-down shows one entry per activity
-- with every participant and their times. This has nothing to do with blocks.guest_visible: participants are never sent
-- to the public RSVP page.
--
-- `label` is a copy of the person's name at the time they were added. It lets vendors (who may read the whole day's
-- timetable, migration 048, but not the guest or planner tables) show the names without any extra read access.
-- Vendors see every participant, guests included, on purpose: they know the couple's names from the contracts.

create table public.timetable_participants (
  id            uuid primary key default gen_random_uuid(),
  block_id      uuid not null references public.timetable_blocks(id) on delete cascade,
  project_id    uuid not null references public.projects(id) on delete cascade,
  kind          text not null check (kind in ('vendor', 'guest', 'team_member')),
  vendor_id     uuid references public.team_vendors(id) on delete cascade,
  guest_id      uuid references public.guests(id) on delete cascade,
  planner_id    uuid references public.planners(id) on delete cascade,
  label         text not null check (char_length(btrim(label)) between 1 and 120),
  full_activity boolean not null default true,
  start_min     integer check (start_min between 0 and 1799),
  end_min       integer check (end_min between 1 and 1800),
  position      integer not null default 0,
  created_at    timestamptz not null default now(),
  -- exactly the id that matches the kind
  check (
    (kind = 'vendor'      and vendor_id is not null and guest_id is null     and planner_id is null) or
    (kind = 'guest'       and guest_id  is not null and vendor_id is null    and planner_id is null) or
    (kind = 'team_member' and planner_id is not null and vendor_id is null   and guest_id is null)
  ),
  -- own times only when not the full activity
  check (
    (full_activity and start_min is null and end_min is null) or
    (not full_activity and start_min is not null and end_min is not null and end_min > start_min)
  )
);
create index timetable_participants_block_idx on public.timetable_participants (block_id, position);
create index timetable_participants_project_idx on public.timetable_participants (project_id);
create index timetable_participants_vendor_idx on public.timetable_participants (vendor_id) where vendor_id is not null;
create index timetable_participants_guest_idx on public.timetable_participants (guest_id) where guest_id is not null;
create index timetable_participants_planner_idx on public.timetable_participants (planner_id) where planner_id is not null;
-- One entry per person per activity.
create unique index timetable_participants_unique_person on public.timetable_participants
  (block_id, coalesce(vendor_id, guest_id, planner_id));

-- project_id always comes from the block, and the person must belong to this project's team / project.
create or replace function public.timetable_participant_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  b record;
begin
  select project_id, start_min, end_min into b from public.timetable_blocks where id = new.block_id;
  if not found then
    raise exception 'Activity not found' using errcode = '23503';
  end if;
  new.project_id := b.project_id;

  if new.kind = 'vendor' and not exists (
    select 1 from public.team_vendors v join public.projects p on p.team_id = v.team_id
     where v.id = new.vendor_id and p.id = new.project_id
  ) then
    raise exception 'Vendor does not belong to this project''s team' using errcode = '23514';
  end if;
  if new.kind = 'guest' and not exists (
    select 1 from public.guests g where g.id = new.guest_id and g.project_id = new.project_id
  ) then
    raise exception 'Guest does not belong to this project' using errcode = '23514';
  end if;
  if new.kind = 'team_member' and not exists (
    select 1 from public.planners pl join public.projects p on p.team_id = pl.team_id
     where pl.id = new.planner_id and p.id = new.project_id
  ) then
    raise exception 'Team member does not belong to this project''s team' using errcode = '23514';
  end if;

  -- Own times stay inside the activity.
  if not new.full_activity and (new.start_min < b.start_min or new.end_min > b.end_min) then
    raise exception 'Times must be inside the activity' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger trg_timetable_participant_check
  before insert or update on public.timetable_participants
  for each row execute function public.timetable_participant_check();
revoke execute on function public.timetable_participant_check() from anon, authenticated, public;

alter table public.timetable_participants enable row level security;

create policy planner_manage_accessible_timetable_participants on public.timetable_participants
  for all to authenticated
  using (public.planner_can_access_project(project_id))
  with check (public.planner_can_access_project(project_id));

create policy vendor_view_timetable_participants on public.timetable_participants
  for select to authenticated using (public.vendor_can_view_project(project_id));
