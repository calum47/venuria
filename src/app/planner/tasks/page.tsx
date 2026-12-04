import { projectTitle } from '@/lib/projectTitle'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import type { DbTeamCategory, DbTeamVendor } from '@/types/db'
import { TASK_SELECT, toTaskViews, type DbProjectTask } from '@/lib/tasks'
import TaskBoard from '@/components/tasks/TaskBoard'

/** My Tasks: every task assigned to me, across projects. New tasks pick their project here. */
export default async function MyTasksPage() {
  const supabase = await createClient()
  const t = await getTranslations('Tasks')
  const ctx = await getPlannerContext(supabase)
  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{(await getTranslations('Planner'))('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }

  const [{ data: tasks, error }, { data: categories }, { data: vendors }, { data: people }, { data: projectRows }, { data: editable }] = await Promise.all([
    // Mine; for Managers and Leads also every visible task (filtered below to the ones with no owner in the team).
    ctx.planner.role === 'member'
      ? supabase.from('project_tasks').select(TASK_SELECT).eq('assignee_id', ctx.planner.id)
      : supabase.from('project_tasks').select(TASK_SELECT),
    supabase.from('team_categories').select('*').eq('team_id', ctx.team.id).order('sort_order').order('name'),
    supabase.from('team_vendors').select('*').eq('team_id', ctx.team.id).order('name'),
    supabase.from('planners').select('id, name').eq('team_id', ctx.team.id).order('name'),
    supabase.from('projects').select('id, couple_names, event_date, venues(name)').eq('team_id', ctx.team.id).order('event_date', { ascending: true, nullsFirst: false }),
    // Projects a task can be added to: the ones this planner can edit.
    supabase.from('project_assignees').select('project_id').eq('planner_id', ctx.planner.id),
  ])
  const unknownVenue = (await getTranslations('Common'))('unknownVenue')
  const all = (projectRows ?? []).map((p) => ({
    id: p.id as string,
    title: projectTitle(p.couple_names as string | null, (p.venues as unknown as { name: string } | null)?.name ?? unknownVenue),
  }))
  const mine = new Set((editable ?? []).map((r) => r.project_id as string))
  const lead = ctx.planner.role !== 'member'
  const teamIds = new Set(((people ?? []) as { id: string }[]).map((p) => p.id))
  const shown = ((tasks ?? []) as (DbProjectTask & { project_task_categories: { category_id: string }[] })[]).filter(
    (x) => x.assignee_id === ctx.planner.id || (lead && (!x.assignee_id || !teamIds.has(x.assignee_id))),
  )

  return (
    <main className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="max-w-6xl 3xl:max-w-[100rem] mx-auto space-y-5">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight text-gray-900">{t('myTasks')}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{t('myTasksSubtitle')}</p>
        </div>
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{t('loadError', { message: error.message })}</p>}
        <TaskBoard
          initialTasks={toTaskViews(shown)}
          categories={(categories ?? []) as DbTeamCategory[]}
          vendors={(vendors ?? []) as DbTeamVendor[]}
          people={(people ?? []) as { id: string; name: string }[]}
          me={{ id: ctx.planner.id, userId: ctx.userId, role: ctx.planner.role }}
          projects={lead ? all : all.filter((p) => mine.has(p.id))}
          projectNames={all}
          showProject
        />
      </div>
    </main>
  )
}
