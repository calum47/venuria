-- 110: the admin edits a venue's areas only while the venue has no venue manager.
-- Why: Calum (5 Dec 2026) prepares venues that aren't assigned yet (floor plans, restricted zones, area photos,
-- capacity) from Admin > Venues. Once a venue manager is linked, that venue is theirs and the admin loses edit access.
-- Enforced here, not only in the UI. The admin still sees every venue in the list and can delete it, but can no longer
-- edit it (name, time zone, areas, floor plans, photos, stock). Deletes themselves run server-side with the service role.
-- Reads are unchanged: rooms, venues and catalog items stay publicly readable (RSVP map, planners).
-- Deleting a venue still cascades its rooms: foreign-key actions are not subject to RLS.

create or replace function public.venue_has_manager(p_venue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from venue_managers where venue_id = p_venue_id);
$$;

revoke execute on function public.venue_has_manager(uuid) from public, anon;
grant execute on function public.venue_has_manager(uuid) to authenticated;

-- The venue row: list, create and delete stay; editing only while no manager is linked.
drop policy if exists admin_manage_venues on public.venues;
drop policy if exists admin_read_venues on public.venues;
create policy admin_read_venues on public.venues
  for select to authenticated using (public.is_admin());
drop policy if exists admin_insert_venues on public.venues;
create policy admin_insert_venues on public.venues
  for insert to authenticated with check (public.is_admin());
drop policy if exists admin_update_unassigned_venues on public.venues;
create policy admin_update_unassigned_venues on public.venues
  for update to authenticated
  using (public.is_admin() and not public.venue_has_manager(id))
  with check (public.is_admin() and not public.venue_has_manager(id));
drop policy if exists admin_delete_venues on public.venues;
create policy admin_delete_venues on public.venues
  for delete to authenticated using (public.is_admin());

-- Areas (rooms): floor plan, calibration, boundary, restricted zones, photo, capacity all live on this row.
drop policy if exists admin_manage_rooms on public.rooms;
drop policy if exists admin_manage_unassigned_rooms on public.rooms;
create policy admin_manage_unassigned_rooms on public.rooms
  for all to authenticated
  using (public.is_admin() and not public.venue_has_manager(venue_id))
  with check (public.is_admin() and not public.venue_has_manager(venue_id));

-- Venue stock (catalog items owned by a venue). Rental/vendor catalog items are unchanged for the admin.
drop policy if exists admin_manage_catalog on public.catalog_items;
create policy admin_manage_catalog on public.catalog_items
  for all to authenticated
  using (public.is_admin() and (venue_id is null or not public.venue_has_manager(venue_id)))
  with check (public.is_admin() and (venue_id is null or not public.venue_has_manager(venue_id)));

-- Floor plan and area photo files: stored as floor-plans/<venue_id>/<room_id>/... (lib/supabase/queries.ts).
drop policy if exists admin_manage_floor_plans on storage.objects;
create policy admin_manage_floor_plans on storage.objects
  for all to authenticated
  using (
    bucket_id = 'floor-plans' and public.is_admin()
    and not exists (select 1 from public.venue_managers m where m.venue_id::text = (storage.foldername(name))[1])
  )
  with check (
    bucket_id = 'floor-plans' and public.is_admin()
    and not exists (select 1 from public.venue_managers m where m.venue_id::text = (storage.foldername(name))[1])
  );
