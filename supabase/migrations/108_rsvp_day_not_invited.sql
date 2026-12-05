-- RSVP per event, part 2 (Calum, 5 Dec 2026): the couple (or the planner) can leave a guest out of an extra event,
-- e.g. not invited to the brunch. That guest's RSVP page then only asks about the events they are invited to.
--
--   guest_day_exclusions      one row = this guest is NOT invited to this extra event (default: invited to all).
--                             Adding a row removes any answer the guest already gave for that event.
--   couple_set_day_invite     the couple's switch (planners write the table directly, under RLS).
--   rsvp_submit_v2            answers for events a guest is not invited to are ignored (the app does not send them).
-- The main event cannot be excluded: not inviting someone to the wedding is "Not invited" on the guest (invitation_status).

create table public.guest_day_exclusions (
  guest_id   uuid not null,
  day_id     uuid not null,
  project_id uuid not null references public.projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (guest_id, day_id),
  foreign key (guest_id, project_id) references public.guests (id, project_id) on delete cascade,
  foreign key (day_id, project_id) references public.project_rsvp_days (id, project_id) on delete cascade
);
create index guest_day_exclusions_project_idx on public.guest_day_exclusions (project_id);
create index guest_day_exclusions_day_idx on public.guest_day_exclusions (day_id);

comment on table public.guest_day_exclusions is
  'Guests NOT invited to an extra RSVP event (migration 108). No row = invited.';

create or replace function public.guest_day_exclusions_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from project_rsvp_days where id = new.day_id and is_main) then
    raise exception 'Guests cannot be left out of the main event here' using errcode = 'check_violation';
  end if;
  -- Not invited any more: an earlier answer for that event no longer counts.
  delete from guest_day_answers where guest_id = new.guest_id and day_id = new.day_id;
  return new;
end;
$$;

create trigger guest_day_exclusions_check before insert on public.guest_day_exclusions
  for each row execute function public.guest_day_exclusions_check();
revoke execute on function public.guest_day_exclusions_check() from public, anon, authenticated;

alter table public.guest_day_exclusions enable row level security;
create policy planner_view_guest_day_exclusions on public.guest_day_exclusions
  for select to authenticated using (public.planner_can_view_project(project_id));
create policy planner_insert_guest_day_exclusions on public.guest_day_exclusions
  for insert to authenticated with check (public.planner_can_access_project(project_id));
create policy planner_delete_guest_day_exclusions on public.guest_day_exclusions
  for delete to authenticated using (public.planner_can_access_project(project_id));
create policy admin_manage_guest_day_exclusions on public.guest_day_exclusions
  for all using (public.is_admin()) with check (public.is_admin());

-- ── Couple: invite / not invite a guest to an extra event ──────────────────

create or replace function public.couple_set_day_invite(p_guest uuid, p_day uuid, p_invited boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid := current_couple_project();
begin
  if v_project is null then raise exception 'Not a couple account' using errcode = '42501'; end if;
  if not exists (select 1 from guests where id = p_guest and project_id = v_project)
     or not exists (select 1 from project_rsvp_days where id = p_day and project_id = v_project and not is_main) then
    raise exception 'Guest or event not found' using errcode = '42501';
  end if;
  if p_invited then
    delete from guest_day_exclusions where guest_id = p_guest and day_id = p_day;
  else
    insert into guest_day_exclusions (guest_id, day_id, project_id) values (p_guest, p_day, v_project)
    on conflict do nothing;
  end if;
end;
$$;

revoke execute on function public.couple_set_day_invite(uuid, uuid, boolean) from public, anon;
grant execute on function public.couple_set_day_invite(uuid, uuid, boolean) to authenticated;

-- ── Submit: answers for events a guest is not invited to are dropped ───────
-- Done with a trigger on guest_day_answers rather than another copy of rsvp_submit_v2: a link answer for an
-- excluded event is skipped silently. Planner writes go through the same rule (they would have to re-invite first).

create or replace function public.guest_day_answers_invited()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from guest_day_exclusions where guest_id = new.guest_id and day_id = new.day_id) then
    return null;
  end if;
  return new;
end;
$$;

create trigger guest_day_answers_invited before insert or update on public.guest_day_answers
  for each row execute function public.guest_day_answers_invited();
revoke execute on function public.guest_day_answers_invited() from public, anon, authenticated;
