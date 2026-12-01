// Tasks (migration 076). Every task belongs to a project and one team member.

// 'updated': someone other than the assignee wrote on it (migration 082 moves it there; it was 'in_progress' before).
export const TASK_STATUSES = ['new', 'updated', 'waiting_vendor', 'waiting_couple', 'done'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export type DbProjectTask = {
  id: string
  project_id: string
  title: string
  status: TaskStatus
  /** Null only when the assignee's account was deleted (migration 079): a Manager/Lead must reassign it. */
  assignee_id: string | null
  created_by: string | null
  vendor_id: string | null
  created_at: string
  updated_at: string
  // Migration 079
  due_date: string | null
  assigned_at: string
  assigned_by: string | null
}

export type DbTaskUpdate = {
  id: string
  task_id: string
  author_id: string | null
  author_name: string
  body: string
  created_at: string
}

/** A task with its category ids, as the board uses it. */
export type TaskView = DbProjectTask & { categoryIds: string[] }

/** Rows from `project_tasks` selected with `project_task_categories(category_id)`. */
export function toTaskViews(rows: (DbProjectTask & { project_task_categories?: { category_id: string }[] | null })[]): TaskView[] {
  return rows.map(({ project_task_categories, ...t }) => ({ ...t, categoryIds: (project_task_categories ?? []).map((c) => c.category_id) }))
}

/** Open tasks first by newest change; done tasks last. */
export function sortTasks(list: TaskView[]): TaskView[] {
  return [...list].sort((a, b) => {
    if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1
    return b.updated_at.localeCompare(a.updated_at)
  })
}

export const TASK_SELECT = '*, project_task_categories(category_id)'

/** "overdue" / "today" / null, against a YYYY-MM-DD today. Done tasks are never due. */
export function dueState(t: Pick<DbProjectTask, 'due_date' | 'status'>, today: string): 'overdue' | 'today' | null {
  if (!t.due_date || t.status === 'done') return null
  return t.due_date < today ? 'overdue' : t.due_date === today ? 'today' : null
}
