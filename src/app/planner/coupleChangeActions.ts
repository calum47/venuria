'use server'

import { createClient } from '@/lib/supabase/server'

// Couple change notices (migration 080): the couple's own changes since this planner last dismissed
// them, for the Guests page ('guests') and the 2D editor ('seating'). Read with the planner's session.

export type CoupleChange = { id: string; action: string; name: string; at: string }

const ENTITY = { guests: 'guest', seating: 'seat_assignment' } as const

export async function getCoupleChanges(projectId: string, area: 'guests' | 'seating'): Promise<{ username: string; changes: CoupleChange[]; more: number } | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { data: couple } = await supabase.from('couple_accounts').select('user_id, username').eq('project_id', projectId).maybeSingle()
  if (!couple) return null
  const { data: seen } = await supabase
    .from('couple_change_seen')
    .select('seen_at')
    .eq('user_id', user.id)
    .eq('project_id', projectId)
    .eq('area', area)
    .maybeSingle()
  let q = supabase
    .from('project_activity')
    .select('id, action, summary, created_at', { count: 'exact' })
    .eq('project_id', projectId)
    .eq('actor_user_id', couple.user_id as string)
    .eq('entity', ENTITY[area])
    .order('created_at', { ascending: false })
    .limit(30)
  if (seen?.seen_at) q = q.gt('created_at', seen.seen_at as string)
  const { data, count } = await q
  const changes = (data ?? []).map((r) => {
    const s = (r.summary ?? {}) as { name?: string; guest_name?: string }
    return { id: r.id as string, action: r.action as string, name: s.guest_name ?? s.name ?? '', at: r.created_at as string }
  })
  return { username: couple.username as string, changes, more: Math.max(0, (count ?? changes.length) - changes.length) }
}

export async function markCoupleChangesSeen(projectId: string, area: 'guests' | 'seating'): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return
  await supabase.from('couple_change_seen').upsert({ user_id: user.id, project_id: projectId, area, seen_at: new Date().toISOString() })
}
