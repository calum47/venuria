/**
 * How many of each catalog item a project needs: what is placed in every area, plus what the tables' settings call for.
 * Per item, the planner can tick areas that share the same pieces (project_item_reuse, migration 106), e.g. Ceremony
 * chairs carried to Dinner: those areas count once, at their largest. Table-setting demand is always summed.
 * Shared by the Furniture summary, the PDF and the vendor's materials page so they never disagree.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { LayoutObject } from '@/types'

type Placed = Pick<LayoutObject, 'catalogItemId' | 'isChairFor' | 'tableSetting'> & { roomId: string }

/** itemId → roomId → how many are placed there. */
export function placedByRoom(objects: Placed[]): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>()
  for (const o of objects) {
    const rooms = out.get(o.catalogItemId) ?? new Map<string, number>()
    rooms.set(o.roomId, (rooms.get(o.roomId) ?? 0) + 1)
    out.set(o.catalogItemId, rooms)
  }
  return out
}

/** itemId → the areas the planner ticked as sharing the same pieces. */
export type SharedAreas = Map<string, Set<string>>

/**
 * Placed need per item: the largest count among its shared areas, plus every other area's count.
 * With fewer than two shared areas that is simply the sum.
 */
export function placedNeed(byRoom: Map<string, Map<string, number>>, shared: SharedAreas): Map<string, number> {
  const out = new Map<string, number>()
  for (const [id, rooms] of byRoom) {
    const group = shared.get(id)
    let sharedMax = 0
    let rest = 0
    for (const [roomId, n] of rooms) {
      if (group?.has(roomId)) sharedMax = Math.max(sharedMax, n)
      else rest += n
    }
    out.set(id, sharedMax + rest)
  }
  return out
}

/** Every item the project uses: placed, or on a table's setting. */
export function usedItemIds(objects: Placed[]): string[] {
  const ids = new Set<string>()
  for (const o of objects) {
    ids.add(o.catalogItemId)
    if (o.isChairFor) continue
    for (const line of o.tableSetting?.items ?? []) ids.add(line.catalogItemId)
  }
  return [...ids]
}

/** The shared areas per item on a project. An error (e.g. migration 106 not run yet) reads as "nothing shared". */
export async function loadSharedAreas(supabase: SupabaseClient, projectId: string): Promise<SharedAreas> {
  const out: SharedAreas = new Map()
  const { data, error } = await supabase.from('project_item_reuse').select('catalog_item_id, room_id').eq('project_id', projectId)
  if (error) return out
  for (const r of (data ?? []) as { catalog_item_id: string; room_id: string }[]) {
    out.set(r.catalog_item_id, (out.get(r.catalog_item_id) ?? new Set()).add(r.room_id))
  }
  return out
}
