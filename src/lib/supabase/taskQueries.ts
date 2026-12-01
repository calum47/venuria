import { supabase } from './client'
import { TASK_SELECT, toTaskViews, type DbProjectTask, type DbTaskUpdate, type TaskStatus, type TaskView } from '@/lib/tasks'

// Tasks (migration 076). Browser client: RLS and the guard trigger are the real gate (Members only
// see and assign themselves; updates are append-only and stamped with the signed-in planner).

export type TaskInput = { title: string; assigneeId: string; vendorId: string | null; categoryIds: string[]; dueDate: string | null }

async function reload(id: string): Promise<TaskView> {
  const { data, error } = await supabase.from('project_tasks').select(TASK_SELECT).eq('id', id).single()
  if (error) throw error
  return toTaskViews([data as DbProjectTask & { project_task_categories: { category_id: string }[] }])[0]
}

export async function createTask(projectId: string, input: TaskInput): Promise<TaskView> {
  const { data, error } = await supabase
    .from('project_tasks')
    .insert({ project_id: projectId, title: input.title.trim(), assignee_id: input.assigneeId, vendor_id: input.vendorId, due_date: input.dueDate })
    .select('id')
    .single()
  if (error) throw error
  if (input.categoryIds.length > 0) await setTaskCategories(data.id, [], input.categoryIds)
  return reload(data.id)
}

export async function updateTask(
  id: string,
  patch: Partial<{ title: string; status: TaskStatus; assignee_id: string; vendor_id: string | null; due_date: string | null }>,
): Promise<TaskView> {
  const { error } = await supabase.from('project_tasks').update(patch).eq('id', id)
  if (error) throw error
  return reload(id)
}

/** Adds the categories that are new and removes the ones no longer ticked. */
export async function setTaskCategories(taskId: string, current: string[], next: string[]): Promise<void> {
  const add = next.filter((c) => !current.includes(c))
  const remove = current.filter((c) => !next.includes(c))
  if (add.length > 0) {
    const { error } = await supabase.from('project_task_categories').insert(add.map((category_id) => ({ task_id: taskId, category_id })))
    if (error) throw error
  }
  if (remove.length > 0) {
    const { error } = await supabase.from('project_task_categories').delete().eq('task_id', taskId).in('category_id', remove)
    if (error) throw error
  }
}

export async function deleteTask(id: string): Promise<void> {
  const { data, error } = await supabase.from('project_tasks').delete().eq('id', id).select('id')
  if (error) throw error
  if (!data || data.length === 0) throw new Error('not-allowed')
}

export async function listTaskUpdates(taskId: string): Promise<DbTaskUpdate[]> {
  const { data, error } = await supabase.from('project_task_updates').select('*').eq('task_id', taskId).order('created_at')
  if (error) throw error
  return (data ?? []) as DbTaskUpdate[]
}

/** The author and time are set by the database, never by the browser. */
export async function addTaskUpdate(taskId: string, body: string): Promise<DbTaskUpdate> {
  const { data, error } = await supabase
    .from('project_task_updates')
    .insert({ task_id: taskId, body: body.trim(), author_name: '' })
    .select('*')
    .single()
  if (error) throw error
  return data as DbTaskUpdate
}

/** Records that I opened this task now (clears its "assigned to you" / "updated" notice). */
export async function markTaskSeen(taskId: string, userId: string): Promise<void> {
  await supabase.from('task_seen').upsert({ user_id: userId, task_id: taskId, seen_at: new Date().toISOString() })
}
