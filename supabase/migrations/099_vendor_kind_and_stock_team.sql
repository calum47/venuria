-- 099: Rental companies vs Vendors, and a Team stock for every vendor account.
--
-- kind          'rental' = a rental company (mostly furniture: tables, chairs, mats…). Its main page is Furniture.
--               'vendor' = a vendor (florist, decor, stationery…) whose main page is its Stock of products, with
--               counts that go up and down. Set by the admin when creating the company; both get the same project
--               access and requests.
-- has_vendor_stock keeps its meaning (the Furniture page: tables and chairs it rents out, synced with the editor's
--               catalogue) but is now asked as "Furniture to rent?" and the vendor may change it in its Settings.
-- team_id       whose Team stock the company uses. A login that is also a planner shares its planner team's stock
--               (unchanged rule: one shared stock). A vendor-only login gets a team of its own that has no planners:
--               it only owns the stock. Created automatically for new companies.
--
-- Stock access used to need a planner row (current_team_id / current_planner_role). stock_team_id() and stock_role()
-- answer for both: a planner as before; a vendor-only login as the manager of its company's team. Only the stock
-- tables, their RPCs and the stock-photos folder switch to them; nothing else of the team opens up to the vendor.

alter table public.rental_companies
  add column if not exists kind text not null default 'vendor' check (kind in ('rental', 'vendor')),
  add column if not exists team_id uuid references public.teams (id) on delete set null;
create index if not exists rental_companies_team_id_idx on public.rental_companies (team_id);

-- Backfill: logins that are also planners share their planner team's stock; every other company gets its own team.
update public.rental_companies rc
   set team_id = p.team_id
  from public.rental_managers rm
  join public.planners p on p.user_id = rm.user_id
 where rm.rental_company_id = rc.id and rc.team_id is null and p.team_id is not null;

do $$
declare r record; tid uuid;
begin
  for r in select id, name from public.rental_companies where team_id is null loop
    insert into public.teams (name) values (left(r.name, 80)) returning id into tid;
    update public.rental_companies set team_id = tid where id = r.id;
  end loop;
end $$;

-- New companies: a stock team of their own unless one is given (Admin → add Vendor role passes the planner's team).
create or replace function public.rental_companies_ensure_team()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare tid uuid;
begin
  if new.team_id is null then
    insert into public.teams (name) values (left(new.name, 80)) returning id into tid;
    new.team_id := tid;
  end if;
  return new;
end;
$function$;
drop trigger if exists rental_companies_ensure_team on public.rental_companies;
create trigger rental_companies_ensure_team
  before insert on public.rental_companies
  for each row execute function public.rental_companies_ensure_team();
revoke execute on function public.rental_companies_ensure_team() from public, anon, authenticated;

-- Whose stock the caller works on, and with which role.
create or replace function public.stock_team_id()
returns uuid
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(
    (select team_id from public.planners where user_id = auth.uid()),
    (select rc.team_id
       from public.rental_managers rm
       join public.rental_companies rc on rc.id = rm.rental_company_id
      where rm.user_id = auth.uid() and rc.is_vendor
      limit 1)
  );
$function$;

create or replace function public.stock_role()
returns text
language sql
stable
security definer
set search_path to 'public'
as $function$
  select coalesce(
    (select role from public.planners where user_id = auth.uid()),
    (select 'manager'
       from public.rental_managers rm
       join public.rental_companies rc on rc.id = rm.rental_company_id
      where rm.user_id = auth.uid() and rc.is_vendor and rc.team_id is not null
      limit 1)
  );
$function$;
revoke execute on function public.stock_team_id() from public, anon;
revoke execute on function public.stock_role() from public, anon;
grant execute on function public.stock_team_id() to authenticated;
grant execute on function public.stock_role() to authenticated;

-- A vendor-only login reads its stock team (currency). Planners keep team_members_read_team.
drop policy if exists stock_owner_read_team on public.teams;
create policy stock_owner_read_team on public.teams
  for select using (id = public.stock_team_id());

-- The vendor may change "Furniture to rent?" for its own company (admin keeps full control on /admin).
create or replace function public.set_my_vendor_furniture(p_has_furniture boolean)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  update public.rental_companies rc
     set has_vendor_stock = coalesce(p_has_furniture, false)
   where rc.is_vendor
     and rc.id in (select rm.rental_company_id from public.rental_managers rm where rm.user_id = auth.uid());
  if not found then
    raise exception 'No vendor account is linked to this login' using errcode = '42501';
  end if;
end;
$function$;
revoke execute on function public.set_my_vendor_furniture(boolean) from public, anon;
grant execute on function public.set_my_vendor_furniture(boolean) to authenticated;

-- ── Stock policies: same rules, new helpers ─────────────────────────────────────────────────────────────

drop policy if exists staff_write_stock_items on public.stock_items;
create policy staff_write_stock_items on public.stock_items for all
  using (team_id = public.stock_team_id() and public.stock_role() in ('manager', 'lead'))
  with check (team_id = public.stock_team_id() and public.stock_role() in ('manager', 'lead'));

drop policy if exists staff_write_stock_groups on public.stock_groups;
create policy staff_write_stock_groups on public.stock_groups for all
  using (team_id = public.stock_team_id() and public.stock_role() in ('manager', 'lead'))
  with check (team_id = public.stock_team_id() and public.stock_role() in ('manager', 'lead'));
drop policy if exists team_read_stock_groups on public.stock_groups;
create policy team_read_stock_groups on public.stock_groups for select
  using (team_id = public.stock_team_id());

drop policy if exists staff_write_stock_adjustments on public.stock_adjustments;
create policy staff_write_stock_adjustments on public.stock_adjustments for all
  using (public.stock_role() in ('manager', 'lead') and exists (select 1 from public.stock_items i where i.id = item_id and i.team_id = public.stock_team_id()))
  with check (public.stock_role() in ('manager', 'lead') and exists (select 1 from public.stock_items i where i.id = item_id and i.team_id = public.stock_team_id()));
drop policy if exists team_read_stock_adjustments on public.stock_adjustments;
create policy team_read_stock_adjustments on public.stock_adjustments for select
  using (exists (select 1 from public.stock_items i where i.id = item_id and i.team_id = public.stock_team_id()));

drop policy if exists staff_read_stock_price_history on public.stock_price_history;
create policy staff_read_stock_price_history on public.stock_price_history for select
  using (public.stock_role() in ('manager', 'lead') and exists (select 1 from public.stock_items i where i.id = item_id and i.team_id = public.stock_team_id()));

drop policy if exists staff_write_stock_purchases on public.stock_purchases;
create policy staff_write_stock_purchases on public.stock_purchases for all
  using (public.stock_role() in ('manager', 'lead') and exists (select 1 from public.stock_items i where i.id = item_id and i.team_id = public.stock_team_id()))
  with check (public.stock_role() in ('manager', 'lead') and exists (select 1 from public.stock_items i where i.id = item_id and i.team_id = public.stock_team_id()));

drop policy if exists staff_write_stock_sales on public.stock_sales;
create policy staff_write_stock_sales on public.stock_sales for all
  using (public.stock_role() in ('manager', 'lead') and exists (select 1 from public.stock_items i where i.id = item_id and i.team_id = public.stock_team_id()))
  with check (public.stock_role() in ('manager', 'lead') and exists (select 1 from public.stock_items i where i.id = item_id and i.team_id = public.stock_team_id()));

drop policy if exists staff_write_stock_orders on public.stock_orders;
create policy staff_write_stock_orders on public.stock_orders for all
  using (team_id = public.stock_team_id() and public.stock_role() in ('manager', 'lead'))
  with check (team_id = public.stock_team_id() and public.stock_role() in ('manager', 'lead'));
drop policy if exists team_read_stock_orders on public.stock_orders;
create policy team_read_stock_orders on public.stock_orders for select
  using (team_id = public.stock_team_id());
-- member_add_stock_orders and member_record_stock_sales stay as they are: only planners can be Members.

drop policy if exists staff_write_own_stock_photos on storage.objects;
create policy staff_write_own_stock_photos on storage.objects for all
  using (bucket_id = 'stock-photos' and (storage.foldername(name))[1] = (public.stock_team_id())::text and public.stock_role() in ('manager', 'lead'))
  with check (bucket_id = 'stock-photos' and (storage.foldername(name))[1] = (public.stock_team_id())::text and public.stock_role() in ('manager', 'lead'));

-- ── Stock RPCs: same bodies, new helpers ────────────────────────────────────────────────────────────────

create or replace function public.stock_item_in_my_team(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $function$
  select exists (select 1 from public.stock_items where id = p_item and team_id = public.stock_team_id());
$function$;

create or replace function public.stock_items_for_me()
returns setof public.stock_items
language sql
stable
security definer
set search_path to 'public'
as $function$
  select (x).* from (
    select case when public.stock_role() in ('manager', 'lead') then i
                else jsonb_populate_record(i, '{"cost_price": 0, "sell_price": 0}'::jsonb) end as x,
           i.name as sort_name
    from public.stock_items i where i.team_id = public.stock_team_id()
  ) s order by sort_name;
$function$;

create or replace function public.stock_sales_for_me()
returns setof public.stock_sales
language sql
stable
security definer
set search_path to 'public'
as $function$
  select (x).* from (
    select case when public.stock_role() in ('manager', 'lead') then s
                else jsonb_populate_record(s, '{"unit_price": 0, "unit_cost_snapshot": 0}'::jsonb) end as x,
           s.sold_at as sort_at
    from public.stock_sales s join public.stock_items i on i.id = s.item_id
    where i.team_id = public.stock_team_id()
  ) q order by sort_at desc;
$function$;

create or replace function public.stock_item_totals()
returns table(item_id uuid, units_sold integer, units_out integer, profit numeric)
language sql
stable
security definer
set search_path to 'public'
as $function$
  select i.id,
         coalesce(sum(s.qty), 0)::integer,
         coalesce(sum(case
           when s.return_confirmed_at is null and i.reusable and (i.reusable_since is null or s.sold_at >= i.reusable_since)
             then s.qty else 0 end), 0)::integer,
         case when public.stock_role() in ('manager', 'lead') then
           coalesce(sum(case
             when s.return_confirmed_at is not null
               then s.unit_price * s.qty - s.unit_cost_snapshot * (s.qty - s.returned_qty)
             when i.reusable and (i.reusable_since is null or s.sold_at >= i.reusable_since)
               then s.unit_price * s.qty
             else s.unit_price * s.qty - s.unit_cost_snapshot * s.qty
           end), 0)
         else 0 end
    from public.stock_items i
    left join public.stock_sales s on s.item_id = i.id
   where i.team_id = public.stock_team_id()
   group by i.id;
$function$;

create or replace function public.stock_sales_fill_prices()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare it public.stock_items;
begin
  select * into it from public.stock_items where id = new.item_id;
  if not found then return new; end if;
  new.unit_cost_snapshot := it.cost_price;
  if public.stock_role() = 'member' then new.unit_price := it.sell_price; end if;
  return new;
end;
$function$;
