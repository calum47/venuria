import type { SupabaseClient } from '@supabase/supabase-js'
import { dueState } from './tasks'

// What the bell and the My Projects banner say about tasks (migration 079). Server-side, with the
// planner's own session: RLS decides which tasks are visible.

export type TaskNotice = { taskId: string; projectId: string; title: string; kind: 'assigned' | 'updated' | 'overdue' | 'today' | 'needs_owner' }

export async function taskNotices(
  supabase: SupabaseClient,
  me: { userId: string; plannerId: string; role: 'manager' | 'lead' | 'member'; teamId: string },
  today: string,
): Promise<TaskNotice[]> {
  const { data: mine } = await supabase
    .from('project_tasks')
    .select('id, project_id, title, status, due_date, assigned_at, assigned_by')
    .eq('assignee_id', me.plannerId)
    .neq('status', 'done')
    .limit(500)
  const tasks = mine ?? []
  const ids = tasks.map((t) => t.id as string)
  const [{ data: seenRows }, { data: updateRows }] = ids.length
    ? await Promise.all([
        supabase.from('task_seen').select('task_id, seen_at').eq('user_id', me.userId).in('task_id', ids),
        supabase.from('project_task_updates').select('task_id, created_at, author_id').in('task_id', ids).order('created_at', { ascending: false }).limit(1000),
      ])
    : [{ data: [] }, { data: [] }]
  const seen = new Map((seenRows ?? []).map((r) => [r.task_id as string, r.seen_at as string]))
  const lastOtherUpdate = new Map<string, string>()
  for (const u of updateRows ?? []) {
    if (u.author_id === me.plannerId || lastOtherUpdate.has(u.task_id as string)) continue
    lastOtherUpdate.set(u.task_id as string, u.created_at as string)
  }

  const out: TaskNotice[] = []
  for (const t of tasks) {
    const id = t.id as string
    const base = { taskId: id, projectId: t.project_id as string, title: t.title as string }
    const seenAt = seen.get(id) ?? ''
    if (t.assigned_by && t.assigned_by !== me.plannerId && (t.assigned_at as string) > seenAt) out.push({ ...base, kind: 'assigned' })
    else if ((lastOtherUpdate.get(id) ?? '') > seenAt) out.push({ ...base, kind: 'updated' })
    const due = dueState({ due_date: t.due_date as string | null, status: t.status as 'new' }, today)
    if (due) out.push({ ...base, kind: due })
  }

  // Managers and Leads: tasks whose person left the team or whose account was deleted.
  if (me.role !== 'member') {
    const [{ data: team }, { data: open }] = await Promise.all([
      supabase.from('planners').select('id').eq('team_id', me.teamId),
      supabase.from('project_tasks').select('id, project_id, title, assignee_id').neq('status', 'done').limit(1000),
    ])
    const inTeam = new Set((team ?? []).map((p) => p.id as string))
    for (const t of open ?? []) {
      if (!t.assignee_id || !inTeam.has(t.assignee_id as string)) {
        out.push({ taskId: t.id as string, projectId: t.project_id as string, title: t.title as string, kind: 'needs_owner' })
      }
    }
  }
  return out
}
