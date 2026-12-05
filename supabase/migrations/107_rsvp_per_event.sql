-- RSVP per event (Calum, 5 Dec 2026): guests answer Yes / No for each event of the wedding (e.g. Welcome event,
-- Wedding, Brunch) independently. The names are edited by the planner and the couple.
--
--   project_rsvp_days   the events guests answer for. Exactly one is the main event (is_main): its answer stays
--                       guests.rsvp_status (attending / declined / maybe), so seats, diet count and the counts keep
--                       working unchanged. The others are a plain Yes / No. No rows = the form asks one question, as before.
--   guest_day_answers   one Yes / No per guest per extra event.
--   guest_rsvp_versions + day_answers ({ day_id: true|false }): what each submission said about the extra events.
--   rsvp_submit_v2      each person may carry "days": { day_id: true|false }. Unknown ids are refused. Older app
--                       versions send no "days" and behave exactly as before. A changed Yes / No flags "To review".
--   couple_rename_rsvp_day   the couple renames an event (only rename: adding, removing and order are the planner's).
--
-- Not the timetable days (project_days) and not the RSVP page's day-by-day programme (project_rsvp_events): two
-- events can share a date, and the list works without a timetable.

-- ── Events ──────────────────────────────────────────────────────────────────

create table public.project_rsvp_days (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects(id) on delete cascade,
  position     int  not null default 0,
  name         text not null check (length(btrim(name)) between 1 and 60),
  event_date   date,
  is_main      boolean not null default false,
  -- Same shape as the other RSVP page text (migration 055): { h: { name: hash }, es|en|fr: { name: text } }.
  translations jsonb,
  created_at   timestamptz not null default now(),
  unique (id, project_id)
);
create index project_rsvp_days_project_idx on public.project_rsvp_days (project_id, position);
create unique index project_rsvp_days_one_main on public.project_rsvp_days (project_id) where is_main;

comment on table public.project_rsvp_days is
  'Events guests answer the RSVP for (migration 107). The is_main row''s answer is guests.rsvp_status; the others are in guest_day_answers.';

create or replace function public.project_rsvp_days_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.project_rsvp_days where project_id = new.project_id) >= 8 then
      raise exception 'An RSVP can ask about at most 8 events' using errcode = 'check_violation';
    end if;
    return new;
  end if;
  -- The main event can be renamed and moved, never removed (its answers live on the guests themselves).
  if old.is_main and (tg_op = 'DELETE' or not new.is_main) and exists (select 1 from public.projects where id = old.project_id) then
    raise exception 'The main event cannot be removed' using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger project_rsvp_days_guard before insert or update or delete on public.project_rsvp_days
  for each row execute function public.project_rsvp_days_guard();

alter table public.project_rsvp_days enable row level security;
create policy planner_view_rsvp_days on public.project_rsvp_days
  for select to authenticated using (public.planner_can_view_project(project_id));
create policy planner_insert_rsvp_days on public.project_rsvp_days
  for insert to authenticated with check (public.planner_can_access_project(project_id));
create policy planner_update_rsvp_days on public.project_rsvp_days
  for update to authenticated
  using (public.planner_can_access_project(project_id))
  with check (public.planner_can_access_project(project_id));
create policy planner_delete_rsvp_days on public.project_rsvp_days
  for delete to authenticated using (public.planner_can_access_project(project_id));
create policy admin_manage_rsvp_days on public.project_rsvp_days
  for all using (public.is_admin()) with check (public.is_admin());

-- ── Answers ─────────────────────────────────────────────────────────────────

create table public.guest_day_answers (
  guest_id    uuid not null,
  day_id      uuid not null,
  project_id  uuid not null references public.projects(id) on delete cascade,
  attending   boolean not null,
  source      text not null check (source in ('link', 'planner')),
  answered_at timestamptz not null default now(),
  primary key (guest_id, day_id),
  foreign key (guest_id, project_id) references public.guests (id, project_id) on delete cascade,
  foreign key (day_id, project_id) references public.project_rsvp_days (id, project_id) on delete cascade
);
create index guest_day_answers_project_idx on public.guest_day_answers (project_id);
create index guest_day_answers_day_idx on public.guest_day_answers (day_id);

alter table public.guest_day_answers enable row level security;
create policy planner_view_guest_day_answers on public.guest_day_answers
  for select to authenticated using (public.planner_can_view_project(project_id));
create policy planner_insert_guest_day_answers on public.guest_day_answers
  for insert to authenticated with check (public.planner_can_access_project(project_id));
create policy planner_update_guest_day_answers on public.guest_day_answers
  for update to authenticated
  using (public.planner_can_access_project(project_id))
  with check (public.planner_can_access_project(project_id));
create policy planner_delete_guest_day_answers on public.guest_day_answers
  for delete to authenticated using (public.planner_can_access_project(project_id));
create policy admin_manage_guest_day_answers on public.guest_day_answers
  for all using (public.is_admin()) with check (public.is_admin());

alter table public.guest_rsvp_versions add column day_answers jsonb
  check (day_answers is null or jsonb_typeof(day_answers) = 'object');

-- ── Couple: rename an event ─────────────────────────────────────────────────

create or replace function public.couple_rename_rsvp_day(p_day uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid := current_couple_project();
begin
  if v_project is null then raise exception 'Not a couple account' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 60 then
    raise exception 'Name must be 1–60 characters' using errcode = 'check_violation';
  end if;
  update project_rsvp_days set name = btrim(p_name) where id = p_day and project_id = v_project;
  if not found then raise exception 'Event not found' using errcode = '42501'; end if;
end;
$$;

revoke execute on function public.couple_rename_rsvp_day(uuid, text) from public, anon;
grant execute on function public.couple_rename_rsvp_day(uuid, text) to authenticated;

-- ── Submit: same as migration 069, plus each person's "days" ────────────────

create or replace function public.rsvp_submit_v2(p_token text, p_people jsonb, p_consent boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg      public.project_rsvp;
  g        public.guests;
  n        int;
  i        int;
  p        jsonb;
  nm       text;
  st       text;
  age      text;
  rel      text;
  mode     text;
  diet     text;
  existing text;
  new_diet text;
  new_age  text;
  gid      uuid;
  gids     uuid[] := '{}';
  ids      uuid[] := '{}';
  creates  int := 0;
  today    text := to_char(now() at time zone 'Europe/Madrid', 'YYYY-MM-DD');
  reasons  jsonb;
  last_src text;
  l_from   uuid;
  l_to     uuid;
  l_rel    text;
  days     jsonb;
  dk       text;
  dv       jsonb;
  did      uuid;
  any_yes  boolean;
  away     boolean;
  prev     boolean;
  dname    text;
begin
  select * into cfg from public.project_rsvp where token = p_token;
  if not found or not cfg.enabled then
    return jsonb_build_object('result', 'closed');
  end if;
  if cfg.deadline is not null and (now() at time zone 'Europe/Madrid')::date > cfg.deadline then
    return jsonb_build_object('result', 'closed');
  end if;

  if not coalesce(p_consent, false) or p_people is null or jsonb_typeof(p_people) <> 'array' then
    return jsonb_build_object('result', 'invalid');
  end if;
  n := jsonb_array_length(p_people);
  if n < 1 or n > 9 then
    return jsonb_build_object('result', 'invalid');
  end if;

  -- Validate everything before writing anything.
  for i in 0 .. n - 1 loop
    p    := p_people -> i;
    nm   := btrim(coalesce(p ->> 'name', ''));
    st   := p ->> 'status';
    age  := coalesce(p ->> 'age_group', 'adult');
    rel  := p ->> 'relation';
    mode := coalesce(p ->> 'dietary_mode', 'append');
    if length(nm) not between 1 and 120
       or st is null or st not in ('attending', 'declined', 'maybe')
       or age not in ('adult', 'teen', 'child', 'baby')
       or mode not in ('replace', 'append')
       or length(coalesce(p ->> 'dietary', '')) > 500 then
      return jsonb_build_object('result', 'invalid');
    end if;
    if i > 0 and (rel is null or rel not in ('partner', 'child', 'other')) then
      return jsonb_build_object('result', 'invalid');
    end if;

    -- Extra events: an object of event id → true/false, every id an extra event of this project.
    days := p -> 'days';
    if days is not null and jsonb_typeof(days) <> 'null' then
      if jsonb_typeof(days) <> 'object' then
        return jsonb_build_object('result', 'invalid');
      end if;
      for dk, dv in select * from jsonb_each(days) loop
        if jsonb_typeof(dv) <> 'boolean' then
          return jsonb_build_object('result', 'invalid');
        end if;
        begin
          did := dk::uuid;
        exception when others then
          return jsonb_build_object('result', 'invalid');
        end;
        if not exists (select 1 from public.project_rsvp_days where id = did and project_id = cfg.project_id and not is_main) then
          return jsonb_build_object('result', 'invalid');
        end if;
      end loop;
    end if;

    if nullif(p ->> 'guest_id', '') is not null then
      begin
        gid := (p ->> 'guest_id')::uuid;
      exception when others then
        return jsonb_build_object('result', 'invalid');
      end;
      if gid = any (gids) or not exists (select 1 from public.guests where id = gid and project_id = cfg.project_id) then
        return jsonb_build_object('result', 'invalid');
      end if;
      -- Answering for someone who is on the list is its own switch.
      if i > 0 and not cfg.allow_answer_for_others then
        return jsonb_build_object('result', 'invalid');
      end if;
      gids := gids || gid;
    else
      -- Someone not on the list: allowed for the person filling in the form, and for others only if the planner allows it.
      if i > 0 and not cfg.allow_plus_one then
        return jsonb_build_object('result', 'not_on_list', 'index', i);
      end if;
      creates := creates + 1;
    end if;
  end loop;

  if creates > 0 and (select count(*) from public.rsvp_events
                      where project_id = cfg.project_id and kind = 'create' and created_at > now() - interval '1 hour') + creates > 40 then
    return jsonb_build_object('result', 'rate_limited');
  end if;

  -- Two people answering at the same moment must not each create a row for the other.
  perform pg_advisory_xact_lock(hashtext(cfg.project_id::text));
  perform set_config('rsvp.in_submit', '1', true);
  delete from public.rsvp_prefill_log where created_at < now() - interval '90 days';

  for i in 0 .. n - 1 loop
    p    := p_people -> i;
    nm   := btrim(p ->> 'name');
    st   := p ->> 'status';
    age  := coalesce(p ->> 'age_group', 'adult');
    mode := coalesce(p ->> 'dietary_mode', 'append');
    diet := nullif(btrim(coalesce(p ->> 'dietary', '')), '');
    days := case when jsonb_typeof(p -> 'days') = 'object' then p -> 'days' else null end;
    any_yes := days is not null and exists (select 1 from jsonb_each(days) e where e.value = 'true'::jsonb);
    -- Not coming to anything: not asked for, and we do not keep, new dietary needs.
    away := st = 'declined' and not any_yes;

    if nullif(p ->> 'guest_id', '') is not null then
      gid := (p ->> 'guest_id')::uuid;
      select * into g from public.guests where id = gid and project_id = cfg.project_id for update;

      if g.invitation_status = 'rejected' then
        -- The couple said no to this person: keep what was sent, change nothing.
        insert into public.guest_rsvp_versions (project_id, guest_id, source, entered_by_guest_id, rsvp_status, dietary, age_group, day_answers)
        values (cfg.project_id, gid, 'link', case when i = 0 then null else ids[1] end, st, diet, age, days);
        ids := ids || gid;
        continue;
      end if;

      existing := nullif(btrim(coalesce(g.dietary, '')), '');
      if away then
        new_diet := existing;
      elsif mode = 'replace' then
        new_diet := diet;
      elsif existing is null then
        new_diet := diet;
      elsif diet is null or position(lower(diet) in lower(existing)) > 0 then
        new_diet := existing;
      else
        new_diet := left(existing || '; ' || diet, 500);
      end if;
      -- An age typed in the form only changes the row when it says "not an adult".
      new_age := case when age <> 'adult' then age else g.age_group end;

      reasons := '[]'::jsonb;
      if g.rsvp_status is not null and g.rsvp_status <> st then
        reasons := reasons || jsonb_build_array(jsonb_build_object('reason', 'attendance_changed', 'on', today, 'from', g.rsvp_status, 'to', st));
      end if;
      if days is not null then
        for dk, dv in select * from jsonb_each(days) loop
          select a.attending into prev from public.guest_day_answers a where a.guest_id = gid and a.day_id = dk::uuid;
          if found and prev <> (dv = 'true'::jsonb) then
            select d.name into dname from public.project_rsvp_days d where d.id = dk::uuid;
            reasons := reasons || jsonb_build_array(jsonb_build_object('reason', 'event_changed', 'on', today, 'event', dname, 'to', dv = 'true'::jsonb));
          end if;
        end loop;
      end if;
      if mode = 'replace' and not away and existing is not null and new_diet is null then
        reasons := reasons || jsonb_build_array(jsonb_build_object('reason', 'dietary_removed', 'on', today));
      end if;
      select source into last_src from public.guest_rsvp_versions where guest_id = gid order by id desc limit 1;
      if last_src = 'planner' and (g.rsvp_status is distinct from st or existing is distinct from new_diet) then
        reasons := reasons || jsonb_build_array(jsonb_build_object('reason', 'planner_edit_replaced', 'on', today));
      end if;

      update public.guests
         set rsvp_status = st, rsvp_at = now(), rsvp_source = 'link', rsvp_consent_at = now(),
             dietary = new_diet, age_group = new_age,
             rsvp_needs_review = rsvp_needs_review or jsonb_array_length(reasons) > 0,
             rsvp_review = rsvp_review || reasons
       where id = gid;

      insert into public.guest_rsvp_versions (project_id, guest_id, source, entered_by_guest_id, rsvp_status, dietary, age_group, day_answers)
      values (cfg.project_id, gid, 'link', case when i = 0 then null else ids[1] end, st, new_diet, new_age, days);
    else
      insert into public.guests (project_id, name, dietary, age_group, rsvp_status, rsvp_at, rsvp_source, rsvp_consent_at, rsvp_needs_review, rsvp_review)
      values (cfg.project_id, nm, case when away then null else diet end, age, st, now(), 'link', now(), true,
              jsonb_build_array(jsonb_build_object('reason', 'no_match', 'on', today)))
      returning id into gid;
      insert into public.rsvp_events (project_id, kind) values (cfg.project_id, 'create');
      insert into public.guest_rsvp_versions (project_id, guest_id, source, entered_by_guest_id, rsvp_status, dietary, age_group, day_answers)
      values (cfg.project_id, gid, 'link', case when i = 0 then null else ids[1] end, st, case when away then null else diet end, age, days);
    end if;

    if days is not null then
      insert into public.guest_day_answers (guest_id, day_id, project_id, attending, source, answered_at)
      select gid, e.key::uuid, cfg.project_id, e.value = 'true'::jsonb, 'link', now()
      from jsonb_each(days) e
      on conflict (guest_id, day_id) do update
        set attending = excluded.attending, source = 'link', answered_at = now();
    end if;
    ids := ids || gid;
  end loop;

  -- Links between the person filling in the form and the people they answered for.
  for i in 1 .. n - 1 loop
    gid := ids[i + 1];
    if gid = ids[1] then
      continue;
    end if;
    rel := p_people -> i ->> 'relation';
    if rel = 'partner' then
      l_from := least(ids[1], gid);
      l_to   := greatest(ids[1], gid);
      l_rel  := 'partner';
    elsif rel = 'child' then
      l_from := ids[1];
      l_to   := gid;
      l_rel  := 'parent';
    else
      l_from := ids[1];
      l_to   := gid;
      l_rel  := 'companion';
    end if;
    insert into public.guest_links (project_id, guest_a, guest_b, relation)
    values (cfg.project_id, l_from, l_to, l_rel)
    on conflict do nothing;
  end loop;

  return jsonb_build_object('result', 'ok', 'ids', to_jsonb(ids));
end;
$$;

revoke execute on function public.rsvp_submit_v2(text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.rsvp_submit_v2(text, jsonb, boolean) to service_role;
