import { supabase } from './client'
import type { SupabaseClient } from '@supabase/supabase-js'
import { LayoutObject, ObstacleShape, Point2D, ProjectZone } from '@/types'
import { mapDbZone } from '@/lib/zones'
import { DbLayoutObject, DbProjectActivity, DbProjectZone } from '@/types/db'
import { polygonBoundingBox } from '@/lib/utils/geometry'
import { generateId } from '@/lib/utils/coordinates'
import { deleteGuestAndPhoto } from './guestQueries'

// ─── Venues & Rooms ───────────────────────────────────────────────────────────

export async function getRoomsForVenue(venueId: string) {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('venue_id', venueId)
    .order('created_at')
  if (error) throw error
  return data
}

/** Uploads a room's floor-plan PNG to `floor-plans/{venueId}/{roomId}/` (upsert). Resets calibration and the traced boundary, which belonged to the old image. */
export async function uploadRoomFloorPlan(
  venueId: string,
  roomId: string,
  file: File,
  imageWidthPx: number,
  imageHeightPx: number,
) {
  const path = `${venueId}/${roomId}/plan-${Date.now()}.png`
  const { error: uploadError } = await supabase.storage
    .from('floor-plans')
    .upload(path, file, { upsert: true, contentType: file.type || 'image/png' })
  if (uploadError) throw uploadError

  const { data: publicUrlData } = supabase.storage.from('floor-plans').getPublicUrl(path)

  const { error: updateError } = await supabase
    .from('rooms')
    .update({
      floor_plan_image_url: publicUrlData.publicUrl,
      floor_plan_image_width_px: imageWidthPx,
      floor_plan_image_height_px: imageHeightPx,
      // Reset calibration + boundary + obstacles — they were traced against the
      // previous image and no longer correspond to anything on the new one.
      cm_per_px: null,
      floor_polygon: [],
      obstacles: [],
    })
    .eq('id', roomId)
  if (updateError) throw updateError

  return publicUrlData.publicUrl
}

/** Uploads a photo of the area to `floor-plans/{venueId}/{roomId}/` and stores its public URL (migration 095). */
export async function uploadRoomPhoto(venueId: string, roomId: string, file: Blob, ext: 'jpg' | 'png' | 'webp') {
  const path = `${venueId}/${roomId}/photo-${Date.now()}.${ext}`
  const { error: uploadError } = await supabase.storage
    .from('floor-plans')
    .upload(path, file, { upsert: true, contentType: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` })
  if (uploadError) throw uploadError
  const { data } = supabase.storage.from('floor-plans').getPublicUrl(path)
  const { error } = await supabase.from('rooms').update({ photo_url: data.publicUrl }).eq('id', roomId)
  if (error) throw error
  return data.publicUrl
}

/** Clears the area photo. The old file is removed best-effort; an orphan is harmless. */
export async function removeRoomPhoto(roomId: string, photoUrl: string) {
  const { error } = await supabase.from('rooms').update({ photo_url: null }).eq('id', roomId)
  if (error) throw error
  const marker = '/floor-plans/'
  const i = photoUrl.indexOf(marker)
  if (i >= 0) await supabase.storage.from('floor-plans').remove([decodeURIComponent(photoUrl.slice(i + marker.length))])
}

/** Sets the venue manager's calibration ratio (cm per image pixel) for a room. */
export async function updateRoomCalibration(roomId: string, cmPerPx: number) {
  const { error } = await supabase.from('rooms').update({ cm_per_px: cmPerPx }).eq('id', roomId)
  if (error) throw error
}

/** Saves the traced wall boundary and refreshes the cached bounding_box_width/depth_cm for code that still reads them. */
export async function updateRoomBoundary(roomId: string, floorPolygon: Point2D[]) {
  const { widthCm, depthCm } = polygonBoundingBox(floorPolygon)
  const { error } = await supabase
    .from('rooms')
    .update({
      floor_polygon: floorPolygon,
      ...(floorPolygon.length >= 3
        ? { bounding_box_width_cm: Math.round(widthCm), bounding_box_depth_cm: Math.round(depthCm) }
        : {}),
    })
    .eq('id', roomId)
  if (error) throw error
}

export async function updateRoomObstacles(roomId: string, obstacles: ObstacleShape[]) {
  const { error } = await supabase.from('rooms').update({ obstacles }).eq('id', roomId)
  if (error) throw error
}

export function newObstacleId() {
  return generateId()
}

/** Venue Manager creates a room. Client-side is safe: the venue_manage_own_rooms RLS policy limits it to their own venue. */
export async function createRoom(venueId: string, name: string, type: 'indoor' | 'outdoor') {
  const { data, error } = await supabase
    .from('rooms')
    .insert({ venue_id: venueId, name, type })
    .select('*')
    .single()
  if (error) throw error
  return data
}

/** Venue Manager renames a room (an "area" in the Plan Editor). RLS venue_manage_own_rooms limits it to their own venue. */
export async function renameRoom(roomId: string, name: string) {
  const { error } = await supabase.from('rooms').update({ name }).eq('id', roomId)
  if (error) throw error
}

// ─── Catalog stock ───────────────────────────────────────────────────────────
// catalog_items with no venue and no rental company are the shared master list (names + sizes).
// catalog_item_stock counts how many each venue or rental company owns; informational, not a placement limit.

export async function getMasterCatalogItems(categories: string[]) {
  const { data, error } = await supabase
    .from('catalog_items')
    .select('*')
    .is('venue_id', null)
    .is('rental_company_id', null)
    .in('category', categories)
    .order('category')
    .order('name')
  if (error) throw error
  return data
}

export async function getStock(ownerType: 'venue' | 'rental_company', ownerId: string) {
  const { data, error } = await supabase
    .from('catalog_item_stock')
    .select('catalog_item_id, quantity')
    .eq('owner_type', ownerType)
    .eq('owner_id', ownerId)
  if (error) throw error
  return data
}

export async function upsertStockQuantity(
  catalogItemId: string,
  ownerType: 'venue' | 'rental_company',
  ownerId: string,
  quantity: number,
) {
  const { error } = await supabase
    .from('catalog_item_stock')
    .upsert(
      { catalog_item_id: catalogItemId, owner_type: ownerType, owner_id: ownerId, quantity },
      { onConflict: 'catalog_item_id,owner_type,owner_id' },
    )
  if (error) throw error
}

// ─── Catalog ──────────────────────────────────────────────────────────────────

/** Items placeable in a venue's editor: the shared master list plus anything scoped to this venue. */
export async function getCatalogItems(venueId: string) {
  const [masterResult, venueResult] = await Promise.all([
    supabase
      .from('catalog_items')
      .select('*')
      .is('venue_id', null)
      .is('rental_company_id', null)
      .in('category', ['tables', 'chairs']),
    supabase.from('catalog_items').select('*').eq('venue_id', venueId),
  ])
  if (masterResult.error) throw masterResult.error
  if (venueResult.error) throw venueResult.error

  const seen = new Set<string>()
  const combined = [...masterResult.data, ...venueResult.data].filter((item) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
  return combined.sort(
    (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
  )
}

// ─── Projects ─────────────────────────────────────────────────────────────────

export async function getProject(projectId: string) {
  const { data, error } = await supabase
    .from('projects')
    .select('*')
    .eq('id', projectId)
    .single()
  if (error) throw error
  return data
}

// ─── Layout Objects ───────────────────────────────────────────────────────────

/** Map a raw DB row back to the LayoutObject shape used in the store and canvas. */
export function mapDbObject(obj: DbLayoutObject): LayoutObject {
  const extra = obj.extra_data ?? {}
  return {
    id: obj.id,
    catalogItemId: obj.catalog_item_id,
    positionCm: { x: obj.position_x_cm, y: obj.position_y_cm },
    rotationDeg: obj.rotation_deg,
    quantity: obj.quantity,
    isChairFor:         (extra.isChairFor as string | undefined)        ?? undefined,
    chairIds:           (extra.chairIds as string[] | undefined)         ?? undefined,
    chairCount:         (extra.chairCount as number | undefined)         ?? undefined,
    chairCatalogItemId: (extra.chairCatalogItemId as string | undefined) ?? undefined,
    chairEdge:          (extra.chairEdge as LayoutObject['chairEdge'])   ?? undefined,
    chairSides:         (extra.chairSides as LayoutObject['chairSides']) ?? undefined,
    chairArrangement:   (extra.chairArrangement as LayoutObject['chairArrangement']) ?? undefined,
    tableLabel:         (extra.tableLabel as string | undefined)         ?? undefined,
    tableNote:          (extra.tableNote as string | undefined)          ?? undefined,
    mirrorEnabled:      (extra.mirrorEnabled as boolean | undefined)     ?? undefined,
    tableSetting:       (extra.tableSetting as LayoutObject['tableSetting']) ?? undefined,
    ceremony:           (extra.ceremony as LayoutObject['ceremony'])     ?? undefined,
  }
}

/** Serialize a LayoutObject to the flat DB row shape expected by Supabase. */
export function buildSavePayload(
  objects: LayoutObject[],
  projectId: string,
  roomId: string,
): Array<Omit<DbLayoutObject, 'extra_data'> & { extra_data: Record<string, unknown> }> {
  return objects.map((obj) => ({
    id: obj.id,
    project_id: projectId,
    room_id: roomId,
    catalog_item_id: obj.catalogItemId,
    position_x_cm: Math.round(obj.positionCm.x),
    position_y_cm: Math.round(obj.positionCm.y),
    rotation_deg: obj.rotationDeg,
    quantity: obj.quantity,
    extra_data: {
      isChairFor:         obj.isChairFor,
      chairIds:           obj.chairIds,
      chairCount:         obj.chairCount,
      chairCatalogItemId: obj.chairCatalogItemId,
      chairEdge:          obj.chairEdge,
      chairSides:         obj.chairSides,
      chairArrangement:   obj.chairArrangement,
      tableLabel:         obj.tableLabel,
      tableNote:          obj.tableNote,
      mirrorEnabled:      obj.mirrorEnabled,
      tableSetting:       obj.tableSetting,
      ceremony:           obj.ceremony,
    },
  }))
}

export async function getLayoutObjects(projectId: string, roomId: string): Promise<LayoutObject[]> {
  const { data, error } = await supabase
    .from('layout_objects')
    .select('*')
    .eq('project_id', projectId)
    .eq('room_id', roomId)
  if (error) throw error
  return (data as DbLayoutObject[]).map(mapDbObject)
}

/**
 * Every placed object across a project's rooms (for the stock-shortfall calc).
 * Pass the server client from a Server Component: the default browser client has no session there and RLS silently returns zero rows.
 */
export async function getAllLayoutObjectsForProject(
  projectId: string,
  client: SupabaseClient = supabase,
): Promise<(LayoutObject & { roomId: string })[]> {
  const { data, error } = await client
    .from('layout_objects')
    .select('*')
    .eq('project_id', projectId)
  if (error) throw error
  return (data as DbLayoutObject[]).map((o) => ({ ...mapDbObject(o), roomId: o.room_id }))
}

/** Upserts the project+room's layout objects; DB rows missing from the list are deleted. */
export async function saveLayoutObjects(
  projectId: string,
  roomId: string,
  objects: LayoutObject[],
): Promise<void> {
  if (objects.length === 0) {
    const { error } = await supabase
      .from('layout_objects')
      .delete()
      .eq('project_id', projectId)
      .eq('room_id', roomId)
    if (error) throw new Error(`Delete failed: ${error.message}`)
    return
  }

  const payload = buildSavePayload(objects, projectId, roomId)
  const keepIds = payload.map((o) => o.id)

  const { error: deleteError } = await supabase
    .from('layout_objects')
    .delete()
    .eq('project_id', projectId)
    .eq('room_id', roomId)
    .not('id', 'in', `(${keepIds.join(',')})`)
  if (deleteError) throw new Error(`Delete stale rows failed: ${deleteError.message}`)

  const { error } = await supabase
    .from('layout_objects')
    .upsert(payload, { onConflict: 'id' })
  if (error) throw new Error(`Upsert failed: ${error.message}`)
}

// ─── Guests ───────────────────────────────────────────────────────────────────

export async function getGuests(projectId: string) {
  const { data, error } = await supabase
    .from('guests')
    .select('*')
    .eq('project_id', projectId)
    .order('name')
  if (error) throw error
  return data
}

export async function addGuest(projectId: string, name: string, notes?: string) {
  const { data, error } = await supabase
    .from('guests')
    .insert({ project_id: projectId, name: name.trim(), notes: notes ?? null })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteGuest(guestId: string) {
  // Migration 016: a guest may have a photo in the private guest-photos bucket
  // (and a family that this was the last member of) — delete through the same
  // helper the guest details page uses, so the editor doesn't strand files.
  const { data: guest } = await supabase
    .from('guests')
    .select('id, photo_path, family_id')
    .eq('id', guestId)
    .maybeSingle()
  if (!guest) {
    const { error } = await supabase.from('guests').delete().eq('id', guestId)
    if (error) throw error
    return
  }
  await deleteGuestAndPhoto(guest)
}

// ─── Seat Assignments ─────────────────────────────────────────────────────────

/** All seat assignments of a project. layout_objects are fetched separately (no FK join) to get each assignment's room, so the store can enforce one seat per guest per room. */
export async function getSeatAssignments(projectId: string) {
  const { data: assignments, error: assignError } = await supabase
    .from('seat_assignments')
    .select('*')
    .eq('project_id', projectId)
  if (assignError) throw assignError
  if (!assignments || assignments.length === 0) return []

  // Fetch id → room_id for every layout object in this project
  const { data: layoutObjects, error: loError } = await supabase
    .from('layout_objects')
    .select('id, room_id')
    .eq('project_id', projectId)
  if (loError) throw loError

  const roomById = new Map((layoutObjects ?? []).map((o) => [o.id, o.room_id] as [string, string]))

  return assignments.map((a) => ({
    id: a.id,
    projectId: a.project_id,
    roomId: roomById.get(a.layout_object_id) ?? '',
    guestId: a.guest_id,
    layoutObjectId: a.layout_object_id,
  }))
}

/** Assigns a guest to a chair: clears the chair's previous occupant and the guest's other chair in the same room. */
export async function assignSeat(
  projectId: string,
  guestId: string,
  layoutObjectId: string,
  roomId: string,
) {
  // 1. Clear the previous occupant of this chair
  await supabase
    .from('seat_assignments')
    .delete()
    .eq('layout_object_id', layoutObjectId)

  // 2. Clear any seat the guest already holds in this room
  const { data: roomObjects } = await supabase
    .from('layout_objects')
    .select('id')
    .eq('project_id', projectId)
    .eq('room_id', roomId)

  if (roomObjects && roomObjects.length > 0) {
    const roomObjectIds = roomObjects.map((o) => o.id as string)
    await supabase
      .from('seat_assignments')
      .delete()
      .eq('guest_id', guestId)
      .in('layout_object_id', roomObjectIds)
  }

  // 3. Insert the new assignment
  const { data, error } = await supabase
    .from('seat_assignments')
    .insert({ project_id: projectId, guest_id: guestId, layout_object_id: layoutObjectId })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function unassignSeat(guestId: string) {
  const { error } = await supabase
    .from('seat_assignments')
    .delete()
    .eq('guest_id', guestId)
  if (error) throw error
}

export async function unassignChair(layoutObjectId: string) {
  const { error } = await supabase
    .from('seat_assignments')
    .delete()
    .eq('layout_object_id', layoutObjectId)
  if (error) throw error
}
// ─── Project activity ────────────────────────────────────────────────────────
// project_activity is written only by database triggers; project_visits is each user's "last opened" stamp.


/** When this user last opened the project, or null if never. */
export async function getProjectLastOpenedAt(projectId: string): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data, error } = await supabase
    .from('project_visits')
    .select('last_opened_at')
    .eq('user_id', user.id)
    .eq('project_id', projectId)
    .maybeSingle()
  if (error) throw error
  return data?.last_opened_at ?? null
}

/** Stamp "opened now" for this user + project. */
export async function touchProjectVisit(projectId: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const { error } = await supabase
    .from('project_visits')
    .upsert(
      { user_id: user.id, project_id: projectId, last_opened_at: new Date().toISOString() },
      { onConflict: 'user_id,project_id' },
    )
  if (error) throw error
}

/** Activity since `sinceIso` by OTHER users. Rows with no actor (service-role writes) show as "system". */
export async function getProjectActivitySince(
  projectId: string,
  sinceIso: string,
): Promise<DbProjectActivity[]> {
  const { data: { user } } = await supabase.auth.getUser()
  let query = supabase
    .from('project_activity')
    .select('*')
    .eq('project_id', projectId)
    .gt('created_at', sinceIso)
    .order('created_at', { ascending: false })
    .limit(500)
  if (user) query = query.or(`actor_user_id.neq.${user.id},actor_user_id.is.null`)
  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as DbProjectActivity[]
}

// ─── Project zones ───────────────────────────────────────────────────────────
// Zones are edited one at a time, so every change saves immediately (no debounced full replace).

export async function getProjectZones(projectId: string, roomId: string): Promise<ProjectZone[]> {
  const { data, error } = await supabase
    .from('project_zones')
    .select('*')
    .eq('project_id', projectId)
    .eq('room_id', roomId)
    .order('sort_order')
    .order('created_at')
  if (error) throw error
  return (data as DbProjectZone[]).map(mapDbZone)
}

/** Every zone in the project, for the summary page (server client). */
export async function getAllProjectZones(
  projectId: string,
  client: SupabaseClient = supabase,
): Promise<ProjectZone[]> {
  const { data, error } = await client
    .from('project_zones')
    .select('*')
    .eq('project_id', projectId)
    .order('room_id')
    .order('sort_order')
    .order('created_at')
  if (error) throw error
  return (data as DbProjectZone[]).map(mapDbZone)
}

export async function insertProjectZone(zone: Omit<ProjectZone, 'id'>): Promise<ProjectZone> {
  const { data, error } = await supabase
    .from('project_zones')
    .insert({
      project_id: zone.projectId,
      room_id: zone.roomId,
      name: zone.name,
      color: zone.color,
      shape: zone.shape,
      sort_order: zone.sortOrder,
    })
    .select('*')
    .single()
  if (error) throw error
  return mapDbZone(data as DbProjectZone)
}

export async function updateProjectZone(
  id: string,
  patch: Partial<Pick<ProjectZone, 'name' | 'color' | 'shape' | 'sortOrder'>>,
): Promise<void> {
  const row: Record<string, unknown> = {}
  if (patch.name !== undefined) row.name = patch.name
  if (patch.color !== undefined) row.color = patch.color
  if (patch.shape !== undefined) row.shape = patch.shape
  if (patch.sortOrder !== undefined) row.sort_order = patch.sortOrder
  const { error } = await supabase.from('project_zones').update(row).eq('id', id)
  if (error) throw error
}

export async function deleteProjectZone(id: string): Promise<void> {
  const { error } = await supabase.from('project_zones').delete().eq('id', id)
  if (error) throw error
}
