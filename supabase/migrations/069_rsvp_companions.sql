-- RSVP companions, links and versions (Phase 30).
--
-- Replaces the one "plus-one" per guest with people a guest can answer for in the
-- same form (partner, child, other), linked to each other, and replaces the
-- "first answer only" rule with versions: every submission is kept, the latest
-- one is what the guest row shows, and a flag is raised only when something
-- matters (new person with no match, attendance changed, dietary information
-- removed, a planner edit replaced).
--
--   guests               + teen age group, rsvp_review (why it is flagged),
--                          invitation_status (invited | rejected)
--   guest_links          partner / parent / companion links between guests
--   guest_rsvp_versions  every answer ever given for a guest (link or planner)
--   project_rsvp         + allow_answer_for_others, age_bands, companion_note
--   rsvp_prefill_log     admin-only record of lookups that returned saved dietary text
--   rsvp_submit_v2()     the new write path (the old rsvp_submit stays until the new
--                        app is deployed; a later migration drops it and plus_one_of)
--
-- Everything here is additive or relaxes a rule, so the app that is live today
-- keeps working until the new code is deployed.

-- ── Age groups: add Teen (13-18). Baby = 0-2, Kid ('child') = 3-12, Adult = 19+. ──

alter table public.guests drop constraint guests_age_group_check;
alter table public.guests add constraint guests_age_group_check
  check (age_group in ('adult', 'teen', 'child', 'baby'));

-- ── Guest columns ───────────────────────────────────────────────────────────

alter table public.guests
  add column invitation_status text not null default 'invited'
    check (invitation_status in ('invited', 'rejected')),
  add column rsvp_review jsonb not null default '[]'::jsonb
    check (jsonb_typeof(rsvp_review) = 'array');

-- Guests already flagged were added through the link without a match.
update public.guests set rsvp_review = '[{"reason":"no_match"}]'::jsonb where rsvp_needs_review;

-- A guest can now have several people linked to them (partner + children).
drop index public.guests_one_plus_one_idx;

-- ── Links between guests ────────────────────────────────────────────────────
-- partner    symmetric, stored with guest_a < guest_b
-- parent     guest_a is the parent, guest_b the child
-- companion  guest_a is the guest who added guest_b (someone not on the list, or a friend/date)
-- One link per pair of guests, whichever way round it was entered.

create table public.guest_links (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  guest_a    uuid not null,
  guest_b    uuid not null,
  relation   text not null check (relation in ('partner', 'parent', 'companion')),
  created_at timestamptz not null default now(),
  foreign key (guest_a, project_id) references public.guests (id, project_id) on delete cascade,
  foreign key (guest_b, project_id) references public.guests (id, project_id) on delete cascade,
  check (guest_a <> guest_b),
  check (relation <> 'partner' or guest_a < guest_b)
);
create unique index guest_links_pair_idx
  on public.guest_links (project_id, least(guest_a, guest_b), greatest(guest_a, guest_b));
create index guest_links_a_idx on public.guest_links (guest_a);
create index guest_links_b_idx on public.guest_links (guest_b);

alter table public.guest_links enable row level security;

create policy planner_view_guest_links on public.guest_links
  for select using (public.planner_can_view_project(project_id));
create policy planner_insert_guest_links on public.guest_links
  for insert with check (public.planner_can_access_project(project_id));
create policy planner_update_guest_links on public.guest_links
  for update using (public.planner_can_access_project(project_id))
  with check (public.planner_can_access_project(project_id));
create policy planner_delete_guest_links on public.guest_links
  for delete using (public.planner_can_access_project(project_id));
create policy admin_manage_guest_links on public.guest_links
  for all using (public.is_admin()) with check (public.is_admin());

-- The two plus-ones that exist become companion links.
insert into public.guest_links (project_id, guest_a, guest_b, relation)
select project_id, plus_one_of, id, 'companion'
from public.guests
where plus_one_of is not null
on conflict do nothing;

-- ── Versions of an answer ───────────────────────────────────────────────────

create table public.guest_rsvp_versions (
  id                  bigint generated always as identity primary key,
  project_id          uuid not null references public.projects(id) on delete cascade,
  guest_id            uuid not null,
  source              text not null check (source in ('link', 'planner')),
  -- Who typed it when it was not the guest themselves (null = the guest, or the planner).
  entered_by_guest_id uuid,
  rsvp_status         text check (rsvp_status in ('attending', 'declined', 'maybe')),
  dietary             text check (dietary is null or length(dietary) <= 500),
  age_group           text check (age_group in ('adult', 'teen', 'child', 'baby')),
  created_at          timestamptz not null default now(),
  foreign key (guest_id, project_id) references public.guests (id, project_id) on delete cascade,
  foreign key (entered_by_guest_id, project_id) references public.guests (id, project_id)
    on delete set null (entered_by_guest_id)
);
create index guest_rsvp_versions_guest_idx on public.guest_rsvp_versions (guest_id, id);
create index guest_rsvp_versions_project_idx on public.guest_rsvp_versions (project_id);

alter table public.guest_rsvp_versions enable row level security;
-- Read only for the team; versions are written by rsvp_submit_v2() and the trigger below.
create policy planner_view_guest_rsvp_versions on public.guest_rsvp_versions
  for select using (public.planner_can_view_project(project_id));
create policy admin_manage_guest_rsvp_versions on public.guest_rsvp_versions
  for all using (public.is_admin()) with check (public.is_admin());

-- Answers that exist today become version 1.
insert into public.guest_rsvp_versions (project_id, guest_id, source, rsvp_status, dietary, age_group, created_at)
select project_id, id, rsvp_source, rsvp_status, dietary, age_group, rsvp_at
from public.guests
where rsvp_status is not null;

-- A planner's edit of an answer is a version too, so a later guest answer can tell it replaced one.
-- Writes made by rsvp_submit_v2 (no signed-in user, and the in_submit flag) are skipped: that function writes its own.
create or replace function public.log_guest_planner_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or coalesce(current_setting('rsvp.in_submit', true), '') = '1' then
    return null;
  end if;
  if new.rsvp_status is null then
    return null;
  end if;
  if old.rsvp_status is distinct from new.rsvp_status
     or old.dietary   is distinct from new.dietary
     or old.age_group is distinct from new.age_group then
    insert into public.guest_rsvp_versions (project_id, guest_id, source, rsvp_status, dietary, age_group)
    values (new.project_id, new.id, 'planner', new.rsvp_status, new.dietary, new.age_group);
  end if;
  return null;
end;
$$;

create trigger trg_guest_planner_version
  after update on public.guests
  for each row execute function public.log_guest_planner_version();

revoke execute on function public.log_guest_planner_version() from public, anon, authenticated;

-- ── Page settings ───────────────────────────────────────────────────────────
-- allow_plus_one now means "guests may add people who are not on the list" (they are flagged for review).

alter table public.project_rsvp
  add column allow_answer_for_others boolean not null default true,
  add column age_bands text[] not null default array['baby', 'child', 'teen']::text[],
  add column companion_note text check (companion_note is null or length(companion_note) <= 500);
alter table public.project_rsvp add constraint project_rsvp_age_bands_check
  check (age_bands <@ array['baby', 'child', 'teen']::text[]);

-- ── Admin-only record of lookups that returned saved dietary text ───────────
-- visitor_hash is a keyed hash of the visitor's IP address (never the address itself). Kept 90 days.

create table public.rsvp_prefill_log (
  id           bigint generated always as identity primary key,
  project_id   uuid not null references public.projects(id) on delete cascade,
  guest_id     uuid references public.guests(id) on delete set null,
  visitor_hash text,
  created_at   timestamptz not null default now()
);
create index rsvp_prefill_log_project_idx on public.rsvp_prefill_log (project_id, created_at desc);
create index rsvp_prefill_log_age_idx on public.rsvp_prefill_log (created_at);

alter table public.rsvp_prefill_log enable row level security;
create policy admin_read_rsvp_prefill_log on public.rsvp_prefill_log
  for select using (public.is_admin());

-- ── Submit answers for one or several people ────────────────────────────────
-- p_people[0] is the person filling in the form; the others are people they answer for.
-- Each entry: { guest_id (uuid or null = not on the list), name, relation (partner | child | other,
--   not for the first), status, dietary, dietary_mode (replace | append), age_group }.
-- The app matches the names (service role) and passes the guest ids; every id is re-checked here.
-- Everything is validated before the first write, and the writes run in one transaction.
-- result: ok | closed | invalid | not_on_list (+ index) | rate_limited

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

    if nullif(p ->> 'guest_id', '') is not null then
      gid := (p ->> 'guest_id')::uuid;
      select * into g from public.guests where id = gid and project_id = cfg.project_id for update;

      if g.invitation_status = 'rejected' then
        -- The couple said no to this person: keep what was sent, change nothing.
        insert into public.guest_rsvp_versions (project_id, guest_id, source, entered_by_guest_id, rsvp_status, dietary, age_group)
        values (cfg.project_id, gid, 'link', case when i = 0 then null else ids[1] end, st, diet, age);
        ids := ids || gid;
        continue;
      end if;

      existing := nullif(btrim(coalesce(g.dietary, '')), '');
      if st = 'declined' then
        new_diet := existing; -- someone not coming is not asked for dietary needs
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
      if mode = 'replace' and st <> 'declined' and existing is not null and new_diet is null then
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

      insert into public.guest_rsvp_versions (project_id, guest_id, source, entered_by_guest_id, rsvp_status, dietary, age_group)
      values (cfg.project_id, gid, 'link', case when i = 0 then null else ids[1] end, st, new_diet, new_age);
    else
      insert into public.guests (project_id, name, dietary, age_group, rsvp_status, rsvp_at, rsvp_source, rsvp_consent_at, rsvp_needs_review, rsvp_review)
      values (cfg.project_id, nm, case when st = 'declined' then null else diet end, age, st, now(), 'link', now(), true,
              jsonb_build_array(jsonb_build_object('reason', 'no_match', 'on', today)))
      returning id into gid;
      insert into public.rsvp_events (project_id, kind) values (cfg.project_id, 'create');
      insert into public.guest_rsvp_versions (project_id, guest_id, source, entered_by_guest_id, rsvp_status, dietary, age_group)
      values (cfg.project_id, gid, 'link', case when i = 0 then null else ids[1] end, st, case when st = 'declined' then null else diet end, age);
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
