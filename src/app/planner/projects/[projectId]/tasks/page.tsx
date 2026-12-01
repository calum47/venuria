import { projectTitle } from '@/lib/projectTitle'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { getProjectAccess } from '@/lib/projectAccess'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import type { DbTeamCategory, DbTeamVendor } from '@/types/db'
import { TASK_SELECT, toTaskViews, type DbProjectTask } from '@/lib/tasks'
import TaskBoard from '@/components/tasks/TaskBoard'

type Params = { projectId: string }

/** The project's tasks. Members see the ones assigned to them; Managers and Leads see all (RLS, migration 076). */
export default async function ProjectTasksPage({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<{ task?: string | string[] }> }) {
  const { projectId } = await params
  const { task: openTask } = await searchParams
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
  const access = await getProjectAccess(supabase, projectId)
  if (access === 'none') redirect('/planner')

  const { data: project } = await supabase.from('projects').select('id, couple_names, venues(name)').eq('id', projectId).maybeSingle()
  if (!project) notFound()

  const [{ data: tasks, error }, { data: categories }, { data: vendors }, { data: people }] = await Promise.all([
    supabase.from('project_tasks').select(TASK_SELECT).eq('project_id', projectId),
    supabase.from('team_categories').select('*').eq('team_id', ctx.team.id).order('sort_order').order('name'),
    supabase.from('team_vendors').select('*').eq('team_id', ctx.team.id).order('name'),
    supabase.from('planners').select('id, name').eq('team_id', ctx.team.id).order('name'),
  ])
  const venueName = (project.venues as unknown as { name: string } | null)?.name ?? (await getTranslations('Common'))('unknownVenue')
  const title = projectTitle(project.couple_names, venueName)

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="max-w-6xl 3xl:max-w-[100rem] mx-auto space-y-5">
        <div>
          <Link href={`/planner/projects/${projectId}`} className="text-sm text-gray-500 hover:text-gray-900">← {title}</Link>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-gray-900">{t('pageTitle')}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{ctx.planner.role === 'member' ? t('subtitleMember') : t('subtitleLead')}</p>
        </div>
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{t('loadError', { message: error.message })}</p>}
        <div data-tour="tasks-board">
          <TaskBoard
            initialTasks={toTaskViews((tasks ?? []) as (DbProjectTask & { project_task_categories: { category_id: string }[] })[])}
            categories={(categories ?? []) as DbTeamCategory[]}
            vendors={(vendors ?? []) as DbTeamVendor[]}
            people={(people ?? []) as { id: string; name: string }[]}
            me={{ id: ctx.planner.id, userId: ctx.userId, role: ctx.planner.role }}
            initialOpenId={typeof openTask === 'string' ? openTask : null}
            projects={access === 'edit' ? [{ id: projectId, title }] : []}
          />
        </div>
      </div>
    </main>
  )
}
