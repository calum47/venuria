import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * What the signed-in planner may do with a project:
 *   edit  creator, an assignee, or a team Lead/Manager
 *   view  a Public team project they are not assigned to: read all except Payments & Documents
 *   none  cannot see it
 * Decided by the database (planner_project_access), so UI and RLS agree.
 */
export type ProjectAccess = 'edit' | 'view' | 'none'

export async function getProjectAccess(supabase: SupabaseClient, projectId: string): Promise<ProjectAccess> {
  const { data, error } = await supabase.rpc('planner_project_access', { pid: projectId })
  if (error) return 'none'
  return data === 'edit' || data === 'view' ? data : 'none'
}
