import type { SupabaseClient } from '@supabase/supabase-js'

export type CoupleContext = { userId: string; username: string; projectId: string }

/**
 * The signed-in couple's account (migration 078), read with their own session (they may read only
 * their own row). Everything else in the couple area is loaded on the server with the service role,
 * scoped to `projectId`. Null for anyone who is not a couple.
 */
export async function getCoupleContext(supabase: SupabaseClient): Promise<CoupleContext | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { data } = await supabase.from('couple_accounts').select('user_id, username, project_id').eq('user_id', user.id).maybeSingle()
  if (!data) return null
  return { userId: data.user_id as string, username: data.username as string, projectId: data.project_id as string }
}
