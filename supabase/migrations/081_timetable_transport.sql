-- 081: transport items may overlap on the guests' day schedule (decided 1 Dec 2026).
--
-- A timetable item counts as transport when its vendor's category name starts with "transport" (Transport, Transporte,
-- Transports…, any letter case). Guests may then see it alongside the main item (e.g. buses at 23:00, 01:00 and 02:00
-- during the Party), and live delays of other items do not move it: a bus only moves when its own time is changed.
--
-- The flag is kept on the block so every reader (planner, vendors, the public RSVP page) gets it with the block,
-- without needing to read the team's categories. Triggers keep it right when the block's vendor, the vendor's
-- category, or the category's name changes.

alter table public.timetable_blocks add column if not exists is_transport boolean not null default false;

create or replace function public.is_transport_vendor(p_vendor uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select lower(btrim(c.name)) like 'transport%'
      from public.team_vendors v
      join public.team_categories c on c.id = v.category_id
     where v.id = p_vendor
  ), false)
$$;

-- On the block itself: set from its vendor on insert, and when the vendor changes.
create or replace function public.timetable_block_set_transport()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.vendor_id is distinct from old.vendor_id then
    new.is_transport := new.vendor_id is not null and public.is_transport_vendor(new.vendor_id);
  end if;
  return new;
end;
$$;
drop trigger if exists trg_timetable_block_set_transport on public.timetable_blocks;
create trigger trg_timetable_block_set_transport
  before insert or update of vendor_id on public.timetable_blocks
  for each row execute function public.timetable_block_set_transport();

-- A vendor moved to (or out of) a transport category. Also runs when its category is deleted (on delete set null).
create or replace function public.team_vendor_refresh_transport()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  flag boolean := public.is_transport_vendor(new.id);
begin
  update public.timetable_blocks set is_transport = flag where vendor_id = new.id and is_transport is distinct from flag;
  return null;
end;
$$;
drop trigger if exists trg_team_vendor_refresh_transport on public.team_vendors;
create trigger trg_team_vendor_refresh_transport
  after update of category_id on public.team_vendors
  for each row execute function public.team_vendor_refresh_transport();

-- A category renamed to or from "Transport…".
create or replace function public.team_category_refresh_transport()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  flag boolean := lower(btrim(new.name)) like 'transport%';
begin
  update public.timetable_blocks b
     set is_transport = flag
    from public.team_vendors v
   where v.category_id = new.id and b.vendor_id = v.id and b.is_transport is distinct from flag;
  return null;
end;
$$;
drop trigger if exists trg_team_category_refresh_transport on public.team_categories;
create trigger trg_team_category_refresh_transport
  after update of name on public.team_categories
  for each row execute function public.team_category_refresh_transport();

revoke execute on function public.is_transport_vendor(uuid)              from public, anon, authenticated;
revoke execute on function public.timetable_block_set_transport()        from public, anon, authenticated;
revoke execute on function public.team_vendor_refresh_transport()         from public, anon, authenticated;
revoke execute on function public.team_category_refresh_transport()       from public, anon, authenticated;

-- Existing blocks.
update public.timetable_blocks b
   set is_transport = true
  from public.team_vendors v
  join public.team_categories c on c.id = v.category_id
 where b.vendor_id = v.id and lower(btrim(c.name)) like 'transport%';
