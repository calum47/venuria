import { supabase } from './client'
import type { DbProjectAreaUse } from '@/types/db'
import { AREA_USES, type AreaUseMap } from '@/lib/areaUses'

// Area uses per project (migration 096). Browser client; RLS is the gate (planners with edit access write,
// planners who can view and vendors on the project read).

export async function getAreaUses(projectId: string): Promise<DbProjectAreaUse[]> {
  const { data, error } = await supabase.from('project_area_uses').select('*').eq('project_id', projectId)
  if (error) throw error
  return (data ?? []) as DbProjectAreaUse[]
}

/** Saves all four uses at once; a blank one is stored as null so the picker counts as answered. */
export async function saveAreaUses(projectId: string, map: AreaUseMap): Promise<void> {
  const rows = AREA_USES.map((use) => ({ project_id: projectId, use, room_id: map[use] ?? null }))
  const { error } = await supabase.from('project_area_uses').upsert(rows, { onConflict: 'project_id,use' })
  if (error) throw error
}

/** True when any furniture is placed in any area of the project. */
export async function projectHasFurniture(projectId: string): Promise<boolean> {
  const { count, error } = await supabase
    .from('layout_objects')
    .select('id', { count: 'exact', head: true })
    .eq('project_id', projectId)
  if (error) throw error
  return (count ?? 0) > 0
}
