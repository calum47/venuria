// Tasks (migration 076). Every task belongs to a project and one team member.

export const TASK_STATUSES = ['new', 'in_progress', 'waiting_vendor', 'waiting_couple', 'done'] as const
export type TaskStatus = (typeof TASK_STATUSES)[number]

export type DbProjectTask = {
  id: string
  project_id: string
  title: string
  status: TaskStatus
  assignee_id: string
  created_by: string | null
  vendor_id: string | null
  created_at: string
  updated_at: string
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
