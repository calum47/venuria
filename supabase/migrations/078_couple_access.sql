-- Couple access (decisions set 1 Dec 2026, To Do Phase 37).
--
-- One joint login per project, created by the planner, with a username (no email). Supabase Auth
-- still needs an email, so the login uses a hidden address <username>@clients.venuria.app that
-- nobody can receive mail on; the app turns a username into it at sign-in.
--
-- Access model: the couple gets NO row-level access to planner tables. Everything they read is
-- loaded on the server (service role) for their one project and only the allowed columns; every
-- change goes through the couple_* functions below, which check the caller's project. Running as
-- the couple (auth.uid() is theirs) means the existing activity triggers record who changed what.
--
-- Also removes the unused first client design (clients table, projects.client_id /
-- client_permissions, its policies and functions): no rows anywhere used it.

-- ── Remove the old client design ───────────────────────────────────────────
drop policy if exists client_read_own_project on public.projects;
drop policy if exists client_read_own_layout_objects on public.layout_objects;
drop policy if exists client_manage_own_guests on public.guests;
drop policy if exists client_read_own_seat_assignments on public.seat_assignments;
drop policy if exists client_insert_own_seat_assignments on public.seat_assignments;
drop policy if exists client_delete_own_seat_assignments on public.seat_assignments;
drop policy if exists client_read_own_project_zones on public.project_zones;

-- ── Couple accounts ─────────────────────────────────────────────────────────
create table public.couple_accounts (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  project_id        uuid not null unique references public.projects(id) on delete cascade,
  username          text not null check (username ~ '^[A-Za-z0-9._-]{3,40}$'),
  created_by        uuid references public.planners(id) on delete set null,
  created_at        timestamptz not null default now(),
  -- sha256 of the one-time "set your password" link; null once used.
  invite_token_hash text,
  invite_expires_at timestamptz,
  password_set_at   timestamptz
);
create unique index couple_accounts_username_key on public.couple_accounts (lower(username));

alter table public.couple_accounts enable row level security;
create policy couple_read_self on public.couple_accounts
  for select to authenticated using (user_id = (select auth.uid()));
create policy planner_read_couple_account on public.couple_accounts
  for select to authenticated using (planner_can_view_project(project_id));
-- No insert/update/delete policies: accounts are created and changed only by server code.

create or replace function public.activity_actor_name(uid uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select name from public.planners        where user_id = uid limit 1),
    (select name from public.admins          where user_id = uid limit 1),
    (select name from public.venue_managers  where user_id = uid limit 1),
    (select name from public.rental_managers where user_id = uid limit 1),
    (select 'Couple (' || username || ')' from public.couple_accounts where user_id = uid limit 1)
  );
$$;

drop function if exists public.client_project_permission(uuid, text);
drop function if exists public.current_client_id();
alter table public.projects drop column if exists client_id;
alter table public.projects drop column if exists client_permissions;
drop table if exists public.clients;

-- ── What the couple sees and adds ───────────────────────────────────────────
alter table public.guests add column link_sent_at timestamptz;
alter table public.project_payments
  add column visible_to_couple boolean not null default false,
  add column couple_proof_at timestamptz;
alter table public.project_documents
  add column visible_to_couple boolean not null default false,
  add column uploaded_by_couple boolean not null default false;

create or replace function public.current_couple_project()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select project_id from couple_accounts where user_id = auth.uid();
$$;

-- ── Couple actions ──────────────────────────────────────────────────────────
create or replace function public.couple_add_guest(p_name text, p_age text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid := current_couple_project();
  v_id uuid;
begin
  if v_project is null then raise exception 'Not a couple account' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 120 then
    raise exception 'Name must be 1–120 characters' using errcode = 'check_violation';
  end if;
  insert into guests (project_id, name, age_group)
  values (v_project, btrim(p_name), coalesce(nullif(p_age, ''), 'adult'))
  returning id into v_id;
  return v_id;
end;
$$;

-- Only guests who have not answered the RSVP; the planner can still delete anyone.
create or replace function public.couple_remove_guest(p_guest uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid := current_couple_project();
  g guests;
begin
  if v_project is null then raise exception 'Not a couple account' using errcode = '42501'; end if;
  select * into g from guests where id = p_guest and project_id = v_project;
  if not found then raise exception 'Guest not found' using errcode = '42501'; end if;
  if g.rsvp_status is not null or g.rsvp_at is not null then
    raise exception 'This guest has answered the RSVP; ask your planner' using errcode = '42501';
  end if;
  delete from guests where id = p_guest;
end;
$$;

create or replace function public.couple_set_link_sent(p_guest uuid, p_sent boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid := current_couple_project();
begin
  if v_project is null then raise exception 'Not a couple account' using errcode = '42501'; end if;
  update guests set link_sent_at = case when p_sent then now() else null end
   where id = p_guest and project_id = v_project;
  if not found then raise exception 'Guest not found' using errcode = '42501'; end if;
end;
$$;

-- Seat a guest on a chair: same rules as the planner's live page (one seat per guest per room;
-- a taken chair swaps the two guests when the moving guest had a seat in that room).
create or replace function public.couple_seat_guest(p_guest uuid, p_chair uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid := current_couple_project();
  chair     layout_objects;
  old_row   seat_assignments;
  other_row seat_assignments;
begin
  if v_project is null then raise exception 'Not a couple account' using errcode = '42501'; end if;
  select * into chair from layout_objects where id = p_chair and project_id = v_project;
  if not found or chair.extra_data->>'isChairFor' is null then
    raise exception 'Not a chair at a table' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from guests where id = p_guest and project_id = v_project) then
    raise exception 'Guest not found' using errcode = '42501';
  end if;

  select sa.* into old_row
    from seat_assignments sa join layout_objects lo on lo.id = sa.layout_object_id
   where sa.guest_id = p_guest and lo.room_id = chair.room_id
   limit 1;
  select * into other_row from seat_assignments where layout_object_id = p_chair;

  if other_row.id is not null and other_row.guest_id = p_guest then return 'same'; end if;
  if other_row.id is null then
    if old_row.id is null then
      insert into seat_assignments (project_id, guest_id, layout_object_id) values (v_project, p_guest, p_chair);
    else
      update seat_assignments set layout_object_id = p_chair where id = old_row.id;
    end if;
    return 'moved';
  end if;
  delete from seat_assignments where id = other_row.id;
  if old_row.id is null then
    insert into seat_assignments (project_id, guest_id, layout_object_id) values (v_project, p_guest, p_chair);
    return 'replaced';
  end if;
  update seat_assignments set layout_object_id = p_chair where id = old_row.id;
  insert into seat_assignments (project_id, guest_id, layout_object_id) values (v_project, other_row.guest_id, old_row.layout_object_id);
  return 'swapped';
end;
$$;

create or replace function public.couple_clear_seat(p_chair uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid := current_couple_project();
begin
  if v_project is null then raise exception 'Not a couple account' using errcode = '42501'; end if;
  delete from seat_assignments where layout_object_id = p_chair and project_id = v_project;
end;
$$;

-- Proof of payment: the server uploads the PDF, then this records it on a payment the planner
-- shared with the couple. It does not mark the payment paid: the planner confirms that.
create or replace function public.couple_register_proof(p_payment uuid, p_path text, p_size bigint, p_label text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project uuid := current_couple_project();
  pay project_payments;
  v_team uuid;
  v_id uuid;
begin
  if v_project is null then raise exception 'Not a couple account' using errcode = '42501'; end if;
  select * into pay from project_payments where id = p_payment and project_id = v_project and visible_to_couple;
  if not found then raise exception 'Payment not found' using errcode = '42501'; end if;
  select team_id into v_team from projects where id = v_project;
  if p_path not like v_team::text || '/' || v_project::text || '/%' then
    raise exception 'Bad file path' using errcode = '42501';
  end if;
  insert into project_documents (project_id, payment_id, vendor_name, kind, label, storage_path, size_bytes, visible_to_couple, uploaded_by_couple)
  values (v_project, p_payment, pay.vendor_name, 'receipt', left(coalesce(nullif(btrim(p_label), ''), 'Proof of payment'), 150), p_path, p_size, true, true)
  returning id into v_id;
  update project_payments set couple_proof_at = now() where id = p_payment;
  return v_id;
end;
$$;

revoke execute on function public.current_couple_project() from public, anon;
revoke execute on function public.couple_add_guest(text, text) from public, anon;
revoke execute on function public.couple_remove_guest(uuid) from public, anon;
revoke execute on function public.couple_set_link_sent(uuid, boolean) from public, anon;
revoke execute on function public.couple_seat_guest(uuid, uuid) from public, anon;
revoke execute on function public.couple_clear_seat(uuid) from public, anon;
revoke execute on function public.couple_register_proof(uuid, text, bigint, text) from public, anon;
grant execute on function public.current_couple_project() to authenticated;
grant execute on function public.couple_add_guest(text, text) to authenticated;
grant execute on function public.couple_remove_guest(uuid) to authenticated;
grant execute on function public.couple_set_link_sent(uuid, boolean) to authenticated;
grant execute on function public.couple_seat_guest(uuid, uuid) to authenticated;
grant execute on function public.couple_clear_seat(uuid) to authenticated;
grant execute on function public.couple_register_proof(uuid, text, bigint, text) to authenticated;
