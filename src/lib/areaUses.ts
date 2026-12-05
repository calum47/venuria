/**
 * What each venue area is used for on a project (migrations 096, 104): Ceremony, Cocktail, Dinner, Lunch, Welcome.
 * The planner assigns them on the first visit to the Plan Editor; any may be left blank. One use per area.
 */
import type { CapacityMode } from '@/lib/capacity'
import type { DbProjectAreaUse } from '@/types/db'

export type AreaUse = DbProjectAreaUse['use']

/** Display and "first answered" order. */
export const AREA_USES: AreaUse[] = ['ceremony', 'cocktail', 'dinner', 'lunch', 'welcome']

/** use → room id (null = left blank). */
export type AreaUseMap = Partial<Record<AreaUse, string | null>>

export function toUseMap(rows: Pick<DbProjectAreaUse, 'use' | 'room_id'>[]): AreaUseMap {
  const map: AreaUseMap = {}
  for (const r of rows) map[r.use] = r.room_id
  return map
}

/** The area of the first use that has one, in AREA_USES order. */
export function firstAssignedRoom(map: AreaUseMap): string | null {
  for (const u of AREA_USES) if (map[u]) return map[u] ?? null
  return null
}

/** The uses an area serves on this project, in order. */
export function usesOfRoom(map: AreaUseMap, roomId: string): AreaUse[] {
  return AREA_USES.filter((u) => map[u] === roomId)
}

/** The capacity scene a use implies: a Cocktail or a Welcome is a standing drink; the rest are seated. */
export function defaultModeForUses(uses: AreaUse[]): CapacityMode {
  return uses.length > 0 && uses.every((u) => u === 'welcome' || u === 'cocktail') ? 'standing' : 'seated'
}
