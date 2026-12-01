import { createClient } from '@/lib/supabase/server'

/** A signed-in planner who can open this project. Anyone else (including guests) is never a previewer. Server only. */
export async function plannerCanPreview(projectId: string): Promise<boolean> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return false
    const { data } = await supabase.rpc('planner_can_access_project', { pid: projectId })
    return data === true
  } catch {
    return false
  }
}

/** "2027-05-21T15:45" (venue time) from ?at= — a planner previewing the day view at a chosen moment. */
export function parsePreviewAt(v: unknown): { date: string; min: number } | null {
  if (typeof v !== 'string') return null
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(v)
  if (!m) return null
  const h = Number(m[2])
  const mm = Number(m[3])
  if (h > 23 || mm > 59) return null
  return { date: m[1], min: h * 60 + mm }
}
