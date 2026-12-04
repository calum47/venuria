/**
 * The area a person was last on in each project's Plan Editor. Stored on the account (auth user_metadata)
 * so it follows them across devices.
 */
import { supabase } from '@/lib/supabase/client'

export type LastPlan = { room: string; at: number }

const KEY = 'editor_last'
/** Keeps the metadata small: only the most recent projects are remembered. */
const MAX_PROJECTS = 25

type Store = Record<string, LastPlan>

function readStore(meta: Record<string, unknown> | undefined): Store {
  const raw = meta?.[KEY]
  return raw && typeof raw === 'object' ? (raw as Store) : {}
}

export async function getLastPlan(projectId: string): Promise<LastPlan | null> {
  const { data: { user } } = await supabase.auth.getUser()
  const entry = readStore(user?.user_metadata)[projectId]
  return entry && typeof entry.room === 'string' ? entry : null
}

export async function saveLastPlan(projectId: string, room: string): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const store = readStore(user.user_metadata)
  const prev = store[projectId]
  if (prev && prev.room === room) return
  store[projectId] = { room, at: Date.now() }
  const kept = Object.entries(store).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_PROJECTS)
  // updateUser merges top-level keys server-side; other keys are kept.
  const { error } = await supabase.auth.updateUser({ data: { [KEY]: Object.fromEntries(kept) } })
  if (error) throw error
}
