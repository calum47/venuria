-- 071: the RSVP link on the event days ("day of"), live time changes and the seat finder.
--
--   venues.timezone                 IANA time zone of the venue (default Europe/Madrid). Every "now" for a project is worked
--                                    out in its venue's zone, never the guest's phone zone.
--   (the "days need a date" rule is migration 072, applied only after this branch is merged: main still creates undated days)
--   timetable_blocks guest_*         which timetable items guests see on the day, an optional title for guests only, and
--                                    its translations (same format as migration 055, key 'title').
--   project_rsvp.day_of_mode         'off' | 'wedding' (the event date only) | 'all' (every dated timetable day).
--   project_rsvp.seat_finder_from    local time on the wedding day from which guests can look up their seat; null = off.
--   timetable_shifts                 live changes: "from this item on, +N minutes". The planned timetable is never changed;
--                                    views add the shifts on top. extend = the anchor item was already running, so only its
--                                    end (and everything after it) moves.
--   rsvp_events kind 'seat'          seat lookups get their own rate limit.
--   rsvp_seat_gate(token)            token check + rate limit for seat lookups (no deadline: it is used on the day).
--   planner_move_guest_seat()        move a guest to a chair, swapping with whoever sits there (RLS applies: invoker).

-- ── Venue time zone ──────────────────────────────────────────────────────────
alter table public.venues add column if not exists timezone text not null default 'Europe/Madrid';

create or replace function public.venues_check_timezone()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  begin
    perform now() at time zone new.timezone;
  exception when others then
    raise exception 'Unknown time zone: %', new.timezone using errcode = 'check_violation';
  end;
  return new;
end;
$$;

drop trigger if exists venues_check_timezone on public.venues;
create trigger venues_check_timezone before insert or update of timezone on public.venues
  for each row execute function public.venues_check_timezone();

-- ── What guests see of the timetable ─────────────────────────────────────────
alter table public.timetable_blocks
  add column if not exists guest_visible boolean not null default false,
  add column if not exists guest_title text check (guest_title is null or char_length(btrim(guest_title)) between 1 and 120),
  add column if not exists guest_translations jsonb;

-- ── RSVP day-of settings ─────────────────────────────────────────────────────
alter table public.project_rsvp
  add column if not exists day_of_mode text not null default 'wedding' check (day_of_mode in ('off', 'wedding', 'all')),
  add column if not exists seat_finder_from time;

-- ── Live time changes ────────────────────────────────────────────────────────
create table if not exists public.timetable_shifts (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects(id) on delete cascade,
  day_id          uuid not null,
  -- Planned start of the item the change starts from: it applies to every block starting at or after this minute.
  from_min        integer not null check (from_min between 0 and 1800),
  anchor_block_id uuid references public.timetable_blocks(id) on delete set null,
  -- The anchor's title when the change was made (for the list and the activity log, also after the block is deleted).
  label           text not null check (char_length(btrim(label)) between 1 and 120),
  minutes         integer not null check (minutes <> 0 and minutes between -240 and 240),
  extend          boolean not null default false,
  created_by      uuid references auth.users(id) on delete set null,
  created_at      timestamptz not null default now(),
  constraint timetable_shifts_day_fkey
    foreign key (day_id, project_id) references public.project_days(id, project_id) on delete cascade
);
create index if not exists timetable_shifts_day_idx on public.timetable_shifts (day_id, created_at);
create index if not exists timetable_shifts_project_idx on public.timetable_shifts (project_id);
create index if not exists timetable_shifts_anchor_idx on public.timetable_shifts (anchor_block_id) where anchor_block_id is not null;

alter table public.timetable_shifts enable row level security;

drop policy if exists planner_view_timetable_shifts on public.timetable_shifts;
create policy planner_view_timetable_shifts on public.timetable_shifts
  for select to authenticated using (public.planner_can_view_project(project_id));
drop policy if exists vendor_view_timetable_shifts on public.timetable_shifts;
create policy vendor_view_timetable_shifts on public.timetable_shifts
  for select to authenticated using (public.vendor_can_view_project(project_id));
drop policy if exists planner_insert_timetable_shifts on public.timetable_shifts;
create policy planner_insert_timetable_shifts on public.timetable_shifts
  for insert to authenticated with check (public.planner_can_access_project(project_id));
drop policy if exists planner_delete_timetable_shifts on public.timetable_shifts;
create policy planner_delete_timetable_shifts on public.timetable_shifts
  for delete to authenticated using (public.planner_can_access_project(project_id));
drop policy if exists admin_manage_timetable_shifts on public.timetable_shifts;
create policy admin_manage_timetable_shifts on public.timetable_shifts
  for all using (public.is_admin()) with check (public.is_admin());

-- Activity: "Dinner +20 min" added / undone, under the Timetable entity.
create or replace function public.log_timetable_shift_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  rec public.timetable_shifts;
begin
  if tg_op = 'DELETE' then rec := old; else rec := new; end if;
  if tg_op = 'DELETE' and (
    not exists (select 1 from public.projects where id = rec.project_id)
    or not exists (select 1 from public.project_days where id = rec.day_id)
  ) then
    return null;
  end if;
  insert into public.project_activity
    (project_id, room_id, actor_user_id, actor_name, entity, action, entity_id, summary)
  values
    (rec.project_id, null, auth.uid(), public.activity_actor_name(auth.uid()),
     'timetable', case when tg_op = 'INSERT' then 'shifted' else 'unshifted' end, rec.anchor_block_id,
     jsonb_build_object('title', rec.label || ' ' || case when rec.minutes > 0 then '+' else '' end || rec.minutes || ' min'));
  return null;
end;
$$;

drop trigger if exists trg_log_timetable_shift_activity on public.timetable_shifts;
create trigger trg_log_timetable_shift_activity after insert or delete on public.timetable_shifts
  for each row execute function public.log_timetable_shift_activity();

-- ── Seat lookups: own rate limit ─────────────────────────────────────────────
alter table public.rsvp_events drop constraint if exists rsvp_events_kind_check;
alter table public.rsvp_events add constraint rsvp_events_kind_check check (kind in ('lookup', 'create', 'seat'));

create or replace function public.rsvp_seat_gate(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg public.project_rsvp;
begin
  select * into cfg from public.project_rsvp where token = p_token;
  if not found or not cfg.enabled or cfg.seat_finder_from is null or cfg.day_of_mode = 'off' then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;

  delete from public.rsvp_events where created_at < now() - interval '1 day';

  if (select count(*) from public.rsvp_events
      where project_id = cfg.project_id and kind = 'seat' and created_at > now() - interval '10 minutes') >= 600 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  insert into public.rsvp_events (project_id, kind) values (cfg.project_id, 'seat');
  return jsonb_build_object('ok', true, 'project_id', cfg.project_id);
end;
$$;

revoke execute on function public.rsvp_seat_gate(text) from public, anon, authenticated;
grant execute on function public.rsvp_seat_gate(text) to service_role;

-- ── Move / swap a guest's seat (live page) ───────────────────────────────────
-- Runs as the caller, so the seat_assignments policies decide (edit access only).
-- p_chair: a chair at a table in this project. The guest's seat in the chair's room moves there; whoever sat in that chair
-- moves to the guest's old seat (swap), or is left without a seat in that room when the guest had none.
-- Returns 'moved' | 'swapped' | 'replaced' | 'same'.
create or replace function public.planner_move_guest_seat(p_guest uuid, p_chair uuid)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  chair      public.layout_objects;
  g_project  uuid;
  old_row    public.seat_assignments;
  other_row  public.seat_assignments;
begin
  select * into chair from public.layout_objects where id = p_chair;
  if not found or chair.extra_data->>'isChairFor' is null then
    raise exception 'Not a chair at a table' using errcode = 'check_violation';
  end if;
  -- RLS alone would let a plain move touch 0 rows and still report success: refuse up front without edit access.
  if not public.planner_can_access_project(chair.project_id) then
    raise exception 'No edit access to this project' using errcode = '42501';
  end if;
  select project_id into g_project from public.guests where id = p_guest;
  if g_project is null or g_project <> chair.project_id then
    raise exception 'Guest and chair are not in the same project' using errcode = 'check_violation';
  end if;

  select sa.* into old_row
    from public.seat_assignments sa
    join public.layout_objects lo on lo.id = sa.layout_object_id
   where sa.guest_id = p_guest and lo.room_id = chair.room_id
   limit 1;
  select * into other_row from public.seat_assignments where layout_object_id = p_chair;

  if other_row.id is not null and other_row.guest_id = p_guest then
    return 'same';
  end if;

  if other_row.id is null then
    if old_row.id is null then
      insert into public.seat_assignments (project_id, guest_id, layout_object_id) values (chair.project_id, p_guest, p_chair);
    else
      update public.seat_assignments set layout_object_id = p_chair where id = old_row.id;
    end if;
    return 'moved';
  end if;

  -- The chair is taken. Free it first (one guest per chair), then seat our guest, then the other guest takes the old seat.
  delete from public.seat_assignments where id = other_row.id;
  if old_row.id is null then
    insert into public.seat_assignments (project_id, guest_id, layout_object_id) values (chair.project_id, p_guest, p_chair);
    return 'replaced';
  end if;
  update public.seat_assignments set layout_object_id = p_chair where id = old_row.id;
  insert into public.seat_assignments (project_id, guest_id, layout_object_id) values (chair.project_id, other_row.guest_id, old_row.layout_object_id);
  return 'swapped';
end;
$$;

revoke execute on function public.planner_move_guest_seat(uuid, uuid) from public, anon;
grant execute on function public.planner_move_guest_seat(uuid, uuid) to authenticated;
