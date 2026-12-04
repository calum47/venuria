import { supabase } from './client'
import type { DbProjectDay, DbTeamVendor, DbTimetableBlock, DbTimetableParticipant } from '@/types/db'

// Timetable / Run-Down data access (migration 019). Browser client; RLS is the
// real gate (planner_can_access_project for days and blocks, team for vendors).

// ── Days ─────────────────────────────────────────────────────────────────────

export async function createDay(projectId: string, label: string, dayDate: string | null, position: number): Promise<DbProjectDay> {
  const { data, error } = await supabase
    .from('project_days')
    .insert({ project_id: projectId, label: label.trim(), day_date: dayDate, position })
    .select('*')
    .single()
  if (error) throw error
  return data as DbProjectDay
}

export async function updateDay(id: string, patch: { label?: string; day_date?: string | null }): Promise<DbProjectDay> {
  const next = { ...patch, ...(patch.label !== undefined ? { label: patch.label.trim() } : {}) }
  const { data, error } = await supabase.from('project_days').update(next).eq('id', id).select('*').single()
  if (error) throw error
  return data as DbProjectDay
}

/** Deletes the day and (by cascade) every block on it. */
export async function deleteDay(id: string): Promise<void> {
  const { error } = await supabase.from('project_days').delete().eq('id', id)
  if (error) throw error
}

// ── Blocks ───────────────────────────────────────────────────────────────────

export type BlockInput = {
  title: string
  start_min: number
  end_min: number
  vendor_id: string | null
  person: string | null
  notes: string | null
  /** Migration 071: shown to guests on the RSVP link on the day. */
  guest_visible?: boolean
}

export async function createBlock(projectId: string, dayId: string, input: BlockInput): Promise<DbTimetableBlock> {
  const { data: auth } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('timetable_blocks')
    .insert({ project_id: projectId, day_id: dayId, ...input, title: input.title.trim(), created_by: auth.user?.id ?? null })
    .select('*')
    .single()
  if (error) throw error
  return data as DbTimetableBlock
}

export type BlockPatch = Partial<
  BlockInput & { materials: string[]; show_vendor: boolean; show_contact: boolean; show_instagram: boolean }
>

export async function updateBlock(id: string, patch: BlockPatch): Promise<DbTimetableBlock> {
  const next = { ...patch, ...(patch.title !== undefined ? { title: patch.title.trim() } : {}) }
  const { data, error } = await supabase.from('timetable_blocks').update(next).eq('id', id).select('*').single()
  if (error) throw error
  return data as DbTimetableBlock
}

export async function deleteBlock(id: string): Promise<void> {
  const { error } = await supabase.from('timetable_blocks').delete().eq('id', id)
  if (error) throw error
}

// ── Participants (migration 086) ─────────────────────────────────────────────

export type ParticipantInput = {
  kind: DbTimetableParticipant['kind']
  vendor_id: string | null
  guest_id: string | null
  planner_id: string | null
  label: string
  full_activity: boolean
  start_min: number | null
  end_min: number | null
}

/** Replaces the people of an activity with `people` (in order). The list is small, so delete + insert is simplest. */
export async function saveParticipants(projectId: string, blockId: string, people: ParticipantInput[]): Promise<DbTimetableParticipant[]> {
  const del = await supabase.from('timetable_participants').delete().eq('block_id', blockId)
  if (del.error) throw del.error
  if (people.length === 0) return []
  const { data, error } = await supabase
    .from('timetable_participants')
    .insert(people.map((p, i) => ({ ...p, block_id: blockId, project_id: projectId, position: i })))
    .select('*')
  if (error) throw error
  return (data as DbTimetableParticipant[]).sort((a, b) => a.position - b.position)
}

// ── Vendors ──────────────────────────────────────────────────────────────────

export type VendorInput = {
  name: string
  colour: string
  contact_name: string | null
  phone: string | null
  email: string | null
  instagram: string | null
  /** Optional: omit to leave it unchanged. The database adds https:// when missing. */
  website?: string | null
  notes: string | null
  /** Team category (migration 075). Omit to leave it unchanged. */
  category_id?: string | null
}

export async function createVendor(teamId: string, input: VendorInput): Promise<DbTeamVendor> {
  const { data, error } = await supabase
    .from('team_vendors')
    .insert({ team_id: teamId, ...input, name: input.name.trim() })
    .select('*')
    .single()
  if (error) throw error
  return data as DbTeamVendor
}

export async function updateVendor(id: string, input: VendorInput): Promise<DbTeamVendor> {
  const { data, error } = await supabase
    .from('team_vendors')
    .update({ ...input, name: input.name.trim() })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as DbTeamVendor
}

/** Blocks that used this vendor keep existing, just untagged (on delete set null). */
export async function deleteVendor(id: string): Promise<void> {
  const { error } = await supabase.from('team_vendors').delete().eq('id', id)
  if (error) throw error
}

// ── Column order (migration 074) ────────────────────────────────────────────

/** The vendor column order of a project's timetable, left to right (team vendor ids). */
export async function saveLaneOrder(projectId: string, order: string[]): Promise<void> {
  const { error } = await supabase.from('projects').update({ timetable_lane_order: order }).eq('id', projectId)
  if (error) throw error
}
