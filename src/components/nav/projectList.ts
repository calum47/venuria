'use client'

import { supabase } from '@/lib/supabase/client'
import { projectTitle } from '@/lib/projectTitle'

export type ProjectPick = { id: string; title: string; date: string | null }

let last: ProjectPick[] | null = null
let inflight: Promise<ProjectPick[]> | null = null

async function fetchList(fallbackVenue: string): Promise<ProjectPick[]> {
  // Own team only: projects this login can read as a vendor are opened from the vendor side.
  const { data: { session } } = await supabase.auth.getSession()
  const { data: me } = session
    ? await supabase.from('planners').select('team_id').eq('user_id', session.user.id).maybeSingle()
    : { data: null }
  if (!me?.team_id) return []
  const { data, error } = await supabase
    .from('projects')
    .select('id, couple_names, event_date, venues(name)')
    .eq('team_id', me.team_id)
    .order('event_date', { ascending: false, nullsFirst: false })
    .limit(500)
  if (error) throw error
  return (data ?? []).map((p) => ({
    id: p.id as string,
    title: projectTitle(p.couple_names as string | null, (p.venues as unknown as { name: string } | null)?.name ?? fallbackVenue),
    date: (p.event_date as string | null) ?? null,
  }))
}

/**
 * Every project of this planner's team that RLS lets them see, newest event first, for the switcher and search.
 * Calls onList at once with the list from earlier in the visit (if any), then again with a fresh one, so a project
 * created since (or renamed, or deleted) shows without a page refresh.
 */
export function loadProjectList(fallbackVenue: string, onList: (list: ProjectPick[]) => void): void {
  if (last) onList(last)
  inflight ??= fetchList(fallbackVenue).finally(() => { inflight = null })
  inflight.then(
    (list) => { last = list; onList(list) },
    () => { if (!last) onList([]) },
  )
}

/** Projects opened most recently: the last page stored on the account first, then the editor's visit stamps. */
export async function loadRecentIds(): Promise<string[]> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return []
  const [{ data: last }, { data: visits }] = await Promise.all([
    supabase.from('user_last_page').select('project_id').eq('user_id', session.user.id).maybeSingle(),
    supabase.from('project_visits').select('project_id').eq('user_id', session.user.id).order('last_opened_at', { ascending: false }).limit(6),
  ])
  const ids = [last?.project_id as string | undefined, ...(visits ?? []).map((v) => v.project_id as string)].filter((x): x is string => !!x)
  return [...new Set(ids)].slice(0, 5)
}
