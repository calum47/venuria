import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { getProjectHeader } from '@/lib/projectHeader'
import { projectTitle } from '@/lib/projectTitle'
import ProjectDetailsForm from '@/app/planner/ProjectDetailsForm'
import CoupleAccessCard from '../CoupleAccessCard'
import DeleteProjectSection from '../DeleteProjectSection'

/** What is set once per wedding and then left alone: names, dates, who works on it, visibility, the couple's login, delete. */
export default async function ProjectSettingsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const t = await getTranslations('ProjectSettings')
  const tc = await getTranslations('Common')
  const tx = await getTranslations('Planner')
  const tcouple = await getTranslations('Couple')
  const supabase = await createClient()
  const [ctx, header] = await Promise.all([getPlannerContext(supabase), getProjectHeader(projectId)])
  if (!ctx || !header) notFound()
  if (header.access !== 'edit') {
    return (
      <main className="px-4 py-8 sm:px-6">
        <p className="mx-auto max-w-3xl text-sm text-gray-500">{t('noAccess')}</p>
      </main>
    )
  }

  const [{ data: project }, { data: teammates }, { data: assigneeRows }, { data: coupleRow }] = await Promise.all([
    supabase.from('projects').select('id, event_date, due_by, planner_id, visibility, couple_names').eq('id', projectId).maybeSingle(),
    supabase.from('planners').select('id, name').eq('team_id', ctx.team.id).order('name'),
    supabase.from('project_assignees').select('planner_id').eq('project_id', projectId),
    supabase.from('couple_accounts').select('username, password_set_at, invite_expires_at').eq('project_id', projectId).maybeSingle(),
  ])
  if (!project) notFound()

  const nameById = new Map((teammates ?? []).map((m) => [m.id as string, m.name as string]))
  const canAssign = ctx.planner.role === 'manager' || ctx.planner.role === 'lead'
  const canDelete = project.planner_id === ctx.planner.id || canAssign
  const title = projectTitle(project.couple_names, header.venueName ?? tc('unknownVenue'))
  // A suggestion for the couple's username: their names without spaces + the wedding date (ddmmyy).
  const usernameSuggestion = `${(project.couple_names ?? '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '')}${project.event_date ? project.event_date.slice(8, 10) + project.event_date.slice(5, 7) + project.event_date.slice(2, 4) : ''}`.slice(0, 40)
  const card = 'rounded-2xl border border-gray-200 bg-white p-5 shadow-sm'

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <h1 className="text-3xl font-semibold text-gray-900">{t('title')}</h1>

        <section className={card}>
          <h2 className="mb-3 font-serif text-xl font-semibold text-gray-900">{t('details')}</h2>
          <ProjectDetailsForm
            project={{
              id: project.id as string,
              coupleNames: project.couple_names as string | null,
              event_date: project.event_date as string | null,
              due_by: project.due_by as string | null,
              visibility: project.visibility as 'private' | 'public',
              creatorId: project.planner_id as string,
              creatorName: nameById.get(project.planner_id as string) ?? tx('formerTeammate'),
              assignees: (assigneeRows ?? []).map((a) => ({ id: a.planner_id as string, name: nameById.get(a.planner_id as string) ?? tx('formerTeammate') })),
            }}
            meId={ctx.planner.id}
            canAssign={canAssign}
            canToggleVisibility={canAssign || project.planner_id === ctx.planner.id}
            teammates={(teammates ?? []) as { id: string; name: string }[]}
            className="border-0 bg-transparent p-0"
          />
        </section>

        <section id="couple-access" className={`${card} scroll-mt-4`} data-tour="couple-access">
          <h2 className="mb-3 font-serif text-xl font-semibold text-gray-900">{tcouple('title')}</h2>
          <CoupleAccessCard
            embedded
            projectId={projectId}
            suggestion={usernameSuggestion}
            account={coupleRow ? { username: coupleRow.username as string, passwordSet: !!coupleRow.password_set_at, linkValidUntil: (coupleRow.invite_expires_at as string | null) ?? null } : null}
          />
        </section>

        {canDelete && <DeleteProjectSection projectId={projectId} title={title} />}
      </div>
    </main>
  )
}
