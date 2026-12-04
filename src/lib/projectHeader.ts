import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getProjectAccess, type ProjectAccess } from '@/lib/projectAccess'

export type ProjectHeaderData = {
  id: string
  coupleNames: string | null
  eventDate: string | null
  status: string | null
  venueName: string | null
  access: ProjectAccess
}

/**
 * The few project facts the project layout shows on every section, read once per request
 * (the layout and a page asking again share the answer). Null = not visible to this planner.
 */
export const getProjectHeader = cache(async (projectId: string): Promise<ProjectHeaderData | null> => {
  const supabase = await createClient()
  const [{ data: project }, access] = await Promise.all([
    supabase.from('projects').select('id, couple_names, event_date, status, venues(name)').eq('id', projectId).maybeSingle(),
    getProjectAccess(supabase, projectId),
  ])
  if (!project) return null
  return {
    id: project.id as string,
    coupleNames: (project.couple_names as string | null) ?? null,
    eventDate: (project.event_date as string | null) ?? null,
    status: (project.status as string | null) ?? null,
    venueName: (project.venues as unknown as { name: string } | null)?.name ?? null,
    access,
  }
})

/** Same as getProjectAccess, shared with the layout within one request. */
export const getProjectAccessCached = cache(async (projectId: string): Promise<ProjectAccess> => (await getProjectHeader(projectId))?.access ?? 'none')
