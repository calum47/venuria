-- 060: free-text request lines to a vendor (for vendors that have no rentable stock, e.g. a florist,
-- and for custom items that are not in the catalog).
--
-- A planner who can edit the project writes a line ("12 table centrepieces, white roses", optional quantity) for
-- a vendor; the vendor accepts or declines it on its Requests page, with an optional reply note.
-- Any vendor (rental company with the Vendor tag) can receive lines, whether or not it has stock.
-- No stock check, no prices, no link to the catalog or the planner summary.
--
-- Rows are written only through the SECURITY DEFINER functions below (no insert/update/delete policies), so
-- neither side can set what is not theirs:
--   add_vendor_line()          planner (can edit the project): adds a line; also tags the vendor on the project
--   update_vendor_line()       same planner rule: edits the text/quantity and resets the line to pending (clears the reply)
--   delete_vendor_line()       same planner rule
--   respond_to_vendor_line()   the vendor's own login: accept / decline + optional note
-- Removing a vendor from a project also removes that vendor's lines for the project (trigger).
--
-- Applied live 2026-11-28.

create table if not exists public.project_vendor_lines (
  id                uuid primary key default gen_random_uuid(),
  project_id        uuid not null references public.projects(id) on delete cascade,
  rental_company_id uuid not null references public.rental_companies(id) on delete cascade,
  description       text not null check (char_length(btrim(description)) between 1 and 300),
  quantity          integer check (quantity is null or (quantity >= 1 and quantity <= 100000)),
  status            text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  reply_note        text check (reply_note is null or char_length(reply_note) <= 300),
  created_by        uuid references public.planners(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  decided_at        timestamptz
);
create index if not exists project_vendor_lines_project_idx on public.project_vendor_lines (project_id, created_at);
create index if not exists project_vendor_lines_company_idx on public.project_vendor_lines (rental_company_id);

alter table public.project_vendor_lines enable row level security;

create policy admin_manage_project_vendor_lines on public.project_vendor_lines
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy planner_view_project_vendor_lines on public.project_vendor_lines
  for select to authenticated using (public.planner_can_view_project(project_id));

create policy vendor_view_own_project_vendor_lines on public.project_vendor_lines
  for select to authenticated using (rental_company_id = (select public.current_rental_company_id()));

-- ── Planner side ────────────────────────────────────────────────────────────
create or replace function public.add_vendor_line(p_project uuid, p_company uuid, p_description text, p_quantity integer)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare
  d text := btrim(coalesce(p_description, ''));
  new_id uuid;
begin
  if not public.planner_can_access_project(p_project) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  if d = '' or char_length(d) > 300 or (p_quantity is not null and (p_quantity < 1 or p_quantity > 100000)) then
    raise exception 'Invalid request line' using errcode = '22023';
  end if;
  if not exists (select 1 from public.rental_companies rc where rc.id = p_company and rc.is_vendor) then
    raise exception 'That company is not a vendor' using errcode = '42501';
  end if;
  if (select count(*) from public.project_vendor_lines l where l.project_id = p_project and l.rental_company_id = p_company) >= 50 then
    raise exception 'Too many lines for this vendor' using errcode = '54000';
  end if;

  -- Asking a vendor tags it on the project, so it can see the plans (same as item requests).
  insert into public.project_vendors (project_id, rental_company_id, added_by)
    select p_project, p_company, (select pl.id from public.planners pl where pl.user_id = auth.uid() limit 1)
  on conflict do nothing;

  insert into public.project_vendor_lines (project_id, rental_company_id, description, quantity, created_by)
    values (p_project, p_company, d, p_quantity, (select pl.id from public.planners pl where pl.user_id = auth.uid() limit 1))
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.update_vendor_line(p_line uuid, p_description text, p_quantity integer)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  d text := btrim(coalesce(p_description, ''));
  pid uuid;
begin
  select l.project_id into pid from public.project_vendor_lines l where l.id = p_line;
  if pid is null or not public.planner_can_access_project(pid) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  if d = '' or char_length(d) > 300 or (p_quantity is not null and (p_quantity < 1 or p_quantity > 100000)) then
    raise exception 'Invalid request line' using errcode = '22023';
  end if;
  update public.project_vendor_lines
     set description = d, quantity = p_quantity,
         status = 'pending', reply_note = null, decided_at = null, updated_at = now()
   where id = p_line;
end;
$$;

create or replace function public.delete_vendor_line(p_line uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  pid uuid;
begin
  select l.project_id into pid from public.project_vendor_lines l where l.id = p_line;
  if pid is null or not public.planner_can_access_project(pid) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;
  delete from public.project_vendor_lines where id = p_line;
end;
$$;

-- ── Vendor side ─────────────────────────────────────────────────────────────
create or replace function public.respond_to_vendor_line(p_line uuid, p_accept boolean, p_note text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  co uuid := public.current_rental_company_id();
  note text := nullif(left(btrim(coalesce(p_note, '')), 300), '');
begin
  if co is null or p_accept is null or not public.is_active_vendor() then
    raise exception 'No such request' using errcode = '42501';
  end if;
  update public.project_vendor_lines l
     set status = case when p_accept then 'accepted' else 'declined' end,
         reply_note = note, decided_at = now(), updated_at = now()
   where l.id = p_line and l.rental_company_id = co
     and exists (select 1 from public.project_vendors pv where pv.project_id = l.project_id and pv.rental_company_id = co);
  if not found then
    raise exception 'No such request' using errcode = '42501';
  end if;
end;
$$;

-- ── Removing a vendor from a project removes its lines there ────────────────
create or replace function public.project_vendors_drop_lines()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  delete from public.project_vendor_lines where project_id = old.project_id and rental_company_id = old.rental_company_id;
  return old;
end;
$$;
drop trigger if exists project_vendors_drop_lines on public.project_vendors;
create trigger project_vendors_drop_lines after delete on public.project_vendors
  for each row execute function public.project_vendors_drop_lines();

-- ── Privileges: signed-in users only (each function checks the caller itself) ──
revoke execute on function public.add_vendor_line(uuid, uuid, text, integer)   from public, anon;
revoke execute on function public.update_vendor_line(uuid, text, integer)      from public, anon;
revoke execute on function public.delete_vendor_line(uuid)                     from public, anon;
revoke execute on function public.respond_to_vendor_line(uuid, boolean, text)  from public, anon;
revoke execute on function public.project_vendors_drop_lines()                 from public, anon, authenticated;
grant execute on function public.add_vendor_line(uuid, uuid, text, integer)    to authenticated, service_role;
grant execute on function public.update_vendor_line(uuid, text, integer)       to authenticated, service_role;
grant execute on function public.delete_vendor_line(uuid)                      to authenticated, service_role;
grant execute on function public.respond_to_vendor_line(uuid, boolean, text)   to authenticated, service_role;
