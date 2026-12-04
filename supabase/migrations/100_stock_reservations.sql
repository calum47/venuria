-- 100: Reservations, so a vendor (or any team) can see what is free on given dates before quoting.
--
-- stock_reservations        items set aside for a Venuria project or a named outside client, from start_date to
--                           end_date (delivery to pickup). Owned by the stock team (stock_team_id(), migration 099).
-- stock_reservation_lines   what is set aside: Team stock products (stock_item_id) or furniture the team's rental
--                           company has counts for (catalog_item_id, master catalogue + catalog_item_stock), with a quantity.
-- Counting:
--   furniture and reusable products  count only on dates that overlap the reservation (they come back);
--   consumable products              count until the reservation is marked used (they don't come back).
--   "Mark as used" (use_stock_reservation) turns each product line into a Sale with the quantity really used;
--   furniture lines need nothing. Cancelled or used reservations no longer count.
-- project_item_sources (planner requests for furniture) get optional out/back dates. Empty = the event date,
-- which was the only rule before. They count like furniture reservations everywhere availability is worked out.
-- Roles: everyone in the stock team reads; Managers and Leads (and vendor-only logins) write, as for the rest of
-- the stock.

create table if not exists public.stock_reservations (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  project_id  uuid references public.projects (id) on delete cascade,
  client_name text check (client_name is null or char_length(client_name) <= 120),
  start_date  date not null,
  end_date    date not null,
  notes       text check (notes is null or char_length(notes) <= 2000),
  status      text not null default 'reserved' check (status in ('reserved', 'used', 'cancelled')),
  used_at     timestamptz,
  created_by  uuid references auth.users (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now(),
  check (end_date >= start_date),
  check (project_id is not null or nullif(btrim(coalesce(client_name, '')), '') is not null)
);
create index if not exists stock_reservations_team_dates_idx on public.stock_reservations (team_id, start_date, end_date);
create index if not exists stock_reservations_project_id_idx on public.stock_reservations (project_id);
create index if not exists stock_reservations_created_by_idx on public.stock_reservations (created_by);

create table if not exists public.stock_reservation_lines (
  id              uuid primary key default gen_random_uuid(),
  reservation_id  uuid not null references public.stock_reservations (id) on delete cascade,
  stock_item_id   uuid references public.stock_items (id) on delete cascade,
  catalog_item_id uuid references public.catalog_items (id) on delete cascade,
  qty             integer not null check (qty > 0),
  check ((stock_item_id is null) <> (catalog_item_id is null))
);
create unique index if not exists stock_reservation_lines_stock_uq on public.stock_reservation_lines (reservation_id, stock_item_id) where stock_item_id is not null;
create unique index if not exists stock_reservation_lines_catalog_uq on public.stock_reservation_lines (reservation_id, catalog_item_id) where catalog_item_id is not null;
create index if not exists stock_reservation_lines_stock_item_idx on public.stock_reservation_lines (stock_item_id);
create index if not exists stock_reservation_lines_catalog_item_idx on public.stock_reservation_lines (catalog_item_id);

alter table public.project_item_sources
  add column if not exists out_date  date,
  add column if not exists back_date date;
alter table public.project_item_sources
  drop constraint if exists project_item_sources_dates_check;
alter table public.project_item_sources
  add constraint project_item_sources_dates_check check (out_date is null or back_date is null or back_date >= out_date);

-- A project may be linked when the team owns it or the vendor was added to it.
create or replace function public.stock_can_link_project(pid uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select pid is null
      or exists (select 1 from public.projects p where p.id = pid and p.team_id = public.stock_team_id())
      or public.vendor_can_view_project(pid);
$function$;
revoke execute on function public.stock_can_link_project(uuid) from public, anon;
grant execute on function public.stock_can_link_project(uuid) to authenticated;

-- Lines may only point at the reservation team's own products and furniture; On Demand products track no stock.
create or replace function public.stock_reservation_lines_check()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare tid uuid;
begin
  select team_id into tid from public.stock_reservations where id = new.reservation_id;
  if new.stock_item_id is not null
     and not exists (select 1 from public.stock_items i where i.id = new.stock_item_id and i.team_id = tid and not i.on_demand) then
    raise exception 'That product is not in this stock' using errcode = '42501';
  end if;
  if new.catalog_item_id is not null
     and not exists (
       select 1 from public.catalog_item_stock st
         join public.rental_companies rc on rc.id = st.owner_id
        where st.owner_type = 'rental_company' and st.catalog_item_id = new.catalog_item_id and rc.team_id = tid) then
    raise exception 'That furniture is not in this stock' using errcode = '42501';
  end if;
  return new;
end;
$function$;
drop trigger if exists stock_reservation_lines_check on public.stock_reservation_lines;
create trigger stock_reservation_lines_check
  before insert or update on public.stock_reservation_lines
  for each row execute function public.stock_reservation_lines_check();
revoke execute on function public.stock_reservation_lines_check() from public, anon, authenticated;

alter table public.stock_reservations enable row level security;
alter table public.stock_reservation_lines enable row level security;

create policy admin_manage_stock_reservations on public.stock_reservations for all using (public.is_admin()) with check (public.is_admin());
create policy team_read_stock_reservations on public.stock_reservations for select using (team_id = public.stock_team_id());
create policy staff_write_stock_reservations on public.stock_reservations for all
  using (team_id = public.stock_team_id() and public.stock_role() in ('manager', 'lead'))
  with check (team_id = public.stock_team_id() and public.stock_role() in ('manager', 'lead') and public.stock_can_link_project(project_id));

create policy admin_manage_stock_reservation_lines on public.stock_reservation_lines for all using (public.is_admin()) with check (public.is_admin());
create policy team_read_stock_reservation_lines on public.stock_reservation_lines for select
  using (exists (select 1 from public.stock_reservations r where r.id = reservation_id and r.team_id = public.stock_team_id()));
create policy staff_write_stock_reservation_lines on public.stock_reservation_lines for all
  using (public.stock_role() in ('manager', 'lead') and exists (select 1 from public.stock_reservations r where r.id = reservation_id and r.team_id = public.stock_team_id()))
  with check (public.stock_role() in ('manager', 'lead') and exists (select 1 from public.stock_reservations r where r.id = reservation_id and r.team_id = public.stock_team_id()));

-- Everything that holds the caller's stock between two dates, one row per item and holder.
--   source 'reservation' = a stock_reservations line; 'request' = a planner's furniture request (project_item_sources).
--   kind 'stock' = Team stock product; 'furniture' = catalogue item.
-- Consumable products count whatever the dates while the reservation is open.
create or replace function public.stock_held_between(p_from date, p_to date)
returns table(source text, kind text, item_id uuid, qty integer, start_date date, end_date date,
              label text, project_id uuid, reservation_id uuid)
language sql
stable
security definer
set search_path to 'public'
as $function$
  with me as (select public.stock_team_id() as tid)
  select 'reservation', case when l.stock_item_id is not null then 'stock' else 'furniture' end,
         coalesce(l.stock_item_id, l.catalog_item_id), l.qty, r.start_date, r.end_date,
         coalesce(nullif(btrim(p.couple_names), ''), r.client_name), r.project_id, r.id
    from me
    join public.stock_reservations r on r.team_id = me.tid and r.status = 'reserved'
    join public.stock_reservation_lines l on l.reservation_id = r.id
    left join public.stock_items si on si.id = l.stock_item_id
    left join public.projects p on p.id = r.project_id
   where (l.stock_item_id is not null and not si.reusable)
      or (r.start_date <= p_to and r.end_date >= p_from)
  union all
  select 'request', 'furniture', s.catalog_item_id, s.quantity,
         coalesce(s.out_date, p.event_date), coalesce(s.back_date, p.event_date),
         p.couple_names, p.id, null::uuid
    from me
    join public.rental_companies rc on rc.team_id = me.tid
    join public.project_item_sources s on s.rental_company_id = rc.id and s.status <> 'declined' and s.quantity > 0
    join public.projects p on p.id = s.project_id
   where coalesce(s.out_date, p.event_date) is not null
     and coalesce(s.out_date, p.event_date) <= p_to
     and coalesce(s.back_date, p.event_date) >= p_from;
$function$;
revoke execute on function public.stock_held_between(date, date) from public, anon;
grant execute on function public.stock_held_between(date, date) to authenticated;

-- Furniture of one company already held between two dates, apart from one project. Internal helper.
create or replace function public.rental_item_held(p_company uuid, p_item uuid, p_from date, p_to date, p_except_project uuid)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $function$
  select (
    coalesce((
      select sum(s.quantity)
        from public.project_item_sources s
        join public.projects p on p.id = s.project_id
       where s.rental_company_id = p_company and s.catalog_item_id = p_item
         and s.project_id is distinct from p_except_project and s.status <> 'declined'
         and coalesce(s.out_date, p.event_date) <= p_to
         and coalesce(s.back_date, p.event_date) >= p_from), 0)
    + coalesce((
      select sum(l.qty)
        from public.stock_reservation_lines l
        join public.stock_reservations r on r.id = l.reservation_id
        join public.rental_companies rc on rc.id = p_company and rc.team_id = r.team_id
       where l.catalog_item_id = p_item and r.status = 'reserved'
         and r.project_id is distinct from p_except_project
         and r.start_date <= p_to and r.end_date >= p_from), 0)
  )::integer;
$function$;
revoke execute on function public.rental_item_held(uuid, uuid, date, date, uuid) from public, anon, authenticated;

-- Planner summary: what each vendor already has out on this project's dates (was: same event date only).
create or replace function public.rental_committed_elsewhere(p_project uuid, p_items uuid[])
returns table(catalog_item_id uuid, rental_company_id uuid, committed integer)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select st.catalog_item_id, st.owner_id,
         public.rental_item_held(st.owner_id, st.catalog_item_id,
                                 coalesce(src.out_date, me.event_date), coalesce(src.back_date, me.event_date), p_project)
    from public.projects me
    join public.catalog_item_stock st on st.owner_type = 'rental_company' and st.catalog_item_id = any (p_items)
    left join public.project_item_sources src
           on src.project_id = me.id and src.catalog_item_id = st.catalog_item_id and src.rental_company_id = st.owner_id
   where me.id = p_project
     and me.event_date is not null
     and public.planner_can_view_project(p_project);
$function$;

-- Same request flow as 052, with the date-range check.
create or replace function public.request_item_from_vendor(p_project uuid, p_item uuid, p_company uuid, p_qty integer)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  stock integer;
  booked integer;
  d_from date;
  d_to date;
begin
  if not public.planner_can_access_project(p_project) then
    raise exception 'Not allowed on this project' using errcode = '42501';
  end if;

  if coalesce(p_qty, 0) <= 0 then
    delete from public.project_item_sources
     where project_id = p_project and catalog_item_id = p_item and rental_company_id = p_company;
    return;
  end if;

  if not exists (select 1 from public.rental_companies rc where rc.id = p_company and rc.is_vendor and rc.has_vendor_stock) then
    raise exception 'That company is not a vendor with stock' using errcode = '42501';
  end if;

  select coalesce(s.out_date, p.event_date), coalesce(s.back_date, p.event_date) into d_from, d_to
    from public.projects p
    left join public.project_item_sources s
           on s.project_id = p.id and s.catalog_item_id = p_item and s.rental_company_id = p_company
   where p.id = p_project;

  select coalesce(max(quantity), 0) into stock from public.catalog_item_stock
   where catalog_item_id = p_item and owner_type = 'rental_company' and owner_id = p_company;
  booked := case when d_from is null then 0 else public.rental_item_held(p_company, p_item, d_from, d_to, p_project) end;
  if p_qty > stock - booked then
    raise exception 'Only % are free' , greatest(0, stock - booked) using errcode = '23514';
  end if;

  insert into public.project_vendors (project_id, rental_company_id, added_by)
    select p_project, p_company, (select pl.id from public.planners pl where pl.user_id = auth.uid() limit 1)
  on conflict do nothing;

  insert into public.project_item_sources (project_id, catalog_item_id, rental_company_id, quantity, requested_quantity, status, decided_at, updated_at)
    values (p_project, p_item, p_company, p_qty, p_qty, 'pending', null, now())
  on conflict (project_id, catalog_item_id, rental_company_id) do update
    set quantity = excluded.quantity, requested_quantity = excluded.requested_quantity,
        status = 'pending', decided_at = null, updated_at = now();
end;
$function$;

-- Vendor's Requests page: what else holds this item over this request's dates (name kept; was: same day only).
create or replace function public.my_committed_that_day(p_project uuid, p_item uuid)
returns integer
language sql
stable
security definer
set search_path to 'public'
as $function$
  select case when coalesce(src.out_date, me.event_date) is null then 0
              else public.rental_item_held(public.current_rental_company_id(), p_item,
                                           coalesce(src.out_date, me.event_date), coalesce(src.back_date, me.event_date), p_project)
         end
    from public.projects me
    left join public.project_item_sources src
           on src.project_id = me.id and src.catalog_item_id = p_item and src.rental_company_id = public.current_rental_company_id()
   where me.id = p_project
     and public.current_rental_company_id() is not null;
$function$;

-- The vendor sets when a requested item leaves and comes back (delivery and pickup). Null = the event date.
create or replace function public.set_item_request_dates(p_project uuid, p_item uuid, p_out date, p_back date)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_out is not null and p_back is not null and p_back < p_out then
    raise exception 'The return date is before the delivery date' using errcode = '22023';
  end if;
  update public.project_item_sources s
     set out_date = p_out, back_date = p_back, updated_at = now()
   where s.project_id = p_project and s.catalog_item_id = p_item
     and s.rental_company_id = public.current_rental_company_id();
  if not found then
    raise exception 'Request not found' using errcode = '42501';
  end if;
end;
$function$;
revoke execute on function public.set_item_request_dates(uuid, uuid, date, date) from public, anon;
grant execute on function public.set_item_request_dates(uuid, uuid, date, date) to authenticated;

-- "Mark as used": each product line becomes a Sale with the quantity really used (0 = none used), at the
-- product's selling price, tagged to the reservation's project. Furniture lines come back and need nothing.
create or replace function public.use_stock_reservation(p_reservation uuid, p_used jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  r public.stock_reservations;
  l record;
  used integer;
begin
  select * into r from public.stock_reservations where id = p_reservation for update;
  if not found or r.team_id is distinct from public.stock_team_id() or public.stock_role() not in ('manager', 'lead') then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if r.status <> 'reserved' then
    raise exception 'This reservation is already closed' using errcode = '22023';
  end if;

  for l in
    select rl.id, rl.stock_item_id, rl.qty, i.sell_price
      from public.stock_reservation_lines rl
      join public.stock_items i on i.id = rl.stock_item_id
     where rl.reservation_id = r.id
  loop
    used := coalesce((p_used ->> l.id::text)::integer, l.qty);
    if used < 0 then
      raise exception 'Quantities cannot be negative' using errcode = '22023';
    end if;
    if used > 0 then
      insert into public.stock_sales (item_id, qty, unit_price, project_id)
        values (l.stock_item_id, used, l.sell_price, r.project_id);
    end if;
  end loop;

  update public.stock_reservations set status = 'used', used_at = now() where id = r.id;
end;
$function$;
revoke execute on function public.use_stock_reservation(uuid, jsonb) from public, anon;
grant execute on function public.use_stock_reservation(uuid, jsonb) to authenticated;
