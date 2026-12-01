import { supabase } from './client'
import type { DbTeamCategory } from '@/types/db'

// The team's shared category list (migration 075) and the budget total. Browser client:
// RLS is the real gate (team members manage their team's categories and vendors; only people
// with edit access to a project can change its budget).

/** Categories in the team's order, then A–Z. */
export function sortCategories<T extends { name: string; sort_order: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
}

export async function createCategory(teamId: string, name: string, sortOrder: number): Promise<DbTeamCategory> {
  const { data, error } = await supabase
    .from('team_categories')
    .insert({ team_id: teamId, name: name.trim(), sort_order: sortOrder })
    .select('*')
    .single()
  if (error) throw error
  return data as DbTeamCategory
}

export async function renameCategory(id: string, name: string): Promise<DbTeamCategory> {
  const { data, error } = await supabase.from('team_categories').update({ name: name.trim() }).eq('id', id).select('*').single()
  if (error) throw error
  return data as DbTeamCategory
}

/** Vendors in it keep existing, with no category (on delete set null). */
export async function deleteCategory(id: string): Promise<void> {
  const { error } = await supabase.from('team_categories').delete().eq('id', id)
  if (error) throw error
}

export async function setVendorCategory(vendorId: string, categoryId: string | null): Promise<void> {
  const { error } = await supabase.from('team_vendors').update({ category_id: categoryId }).eq('id', vendorId)
  if (error) throw error
}

/** Null clears the total. */
export async function setProjectBudget(projectId: string, total: number | null): Promise<void> {
  const { error } = await supabase.from('projects').update({ budget_total: total }).eq('id', projectId)
  if (error) throw error
}

/** True when a save failed because the name is already used (unique index on the lower-cased name). */
export function isDuplicateName(e: unknown): boolean {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : ''
  return /duplicate|unique/i.test(m)
}
