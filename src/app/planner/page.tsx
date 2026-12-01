import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import NewProjectForm from './NewProjectForm'
import ProjectRow, { type ProjectRowData } from './ProjectRow'
import { daysUntil } from '@/lib/projectDates'
import { projectTitle } from '@/lib/projectTitle'
import AssigneeFilter from './AssigneeFilter'
import PaymentsOverview, { type OverviewPayment } from './PaymentsOverview'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { taskNotices } from '@/lib/taskNotices'
import { madridToday } from '@/lib/rsvp'

/**
 * My projects. RLS decides what each planner gets:
 *   - Member: projects they created or are assigned to (edit), plus the team's Public ones (view only)
 *   - Lead / Manager: every team project (edit), with an assignee filter
 * This page only buckets them: Mine (created by or assigned to me), Team (everything else Public),
 * Teammates' private (Lead/Manager only, kept out of the team list on purpose).
 * The payments calendar/list covers the projects the planner can edit.
 */
export default async function PlannerPage({ searchParams }: { searchParams: Promise<{ assignee?: string | string[] }> }) {
  const tx = await getTranslations('Planner')
  const { assignee: assigneeParam } = await searchParams
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)

  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{tx('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }

  const canAssign = ctx.planner.role === 'manager' || ctx.planner.role === 'lead'

  const [{ data: venues }, { data: projects }, { data: teammates }, { data: assigneeRows }, { data: paymentRows }] = await Promise.all([
    supabase.from('venues').select('id, name').order('name'),
    supabase
      .from('projects')
      .select('id, status, event_date, due_by, created_at, planner_id, visibility, couple_names, venues(name)'),
    supabase.from('planners').select('id, name').eq('team_id', ctx.team.id).order('name'),
    supabase.from('project_assignees').select('project_id, planner_id'),
    supabase.from('project_payments').select('id, project_id, vendor_name, label, amount, due_date, paid_at'),
  ])

  const nameById = new Map<string, string>((teammates ?? []).map((t) => [t.id, t.name]))

  // Everyone assigned to a project.
  const assigneesOf = new Map<string, Set<string>>()
  for (const r of assigneeRows ?? []) assigneesOf.set(r.project_id, (assigneesOf.get(r.project_id) ?? new Set()).add(r.planner_id))

  const allRows: ProjectRowData[] = (projects ?? []).map((p) => {
    const assignees = [...(assigneesOf.get(p.id) ?? [])].map((id) => ({ id, name: nameById.get(id) ?? tx('formerTeammate') }))
    // "Mine" = assigned to me. Creating a project does not count on its own (a new project assigns its creator).
    const isMine = assignees.some((a) => a.id === ctx.planner.id)
    const visibility = p.visibility as 'private' | 'public'
    return {
      id: p.id,
      status: p.status,
      event_date: p.event_date,
      due_by: p.due_by,
      venueName: (p.venues as unknown as { name: string } | null)?.name ?? tx('unknownVenue'),
      coupleNames: p.couple_names,
      creatorId: p.planner_id,
      creatorName: nameById.get(p.planner_id) ?? tx('formerTeammate'),
      assignees,
      visibility,
      // Same rule as planner_can_access_project (migration 064); the database enforces it either way.
      access: isMine || ctx.planner.role === 'manager' || (ctx.planner.role === 'lead' && visibility === 'public') ? 'edit' : 'view',
    }
  })

  // Lead/Manager filter by assignee. Members never get one: their list is already only theirs plus Public.
  // Only a real teammate id counts, so an old ?assignee=none link just shows everyone.
  const assigneeFilter =
    canAssign && typeof assigneeParam === 'string' && (teammates ?? []).some((t) => t.id === assigneeParam) ? assigneeParam : ''
  const rows = assigneeFilter ? allRows.filter((r) => r.assignees.some((a) => a.id === assigneeFilter)) : allRows

  // Payments are only readable on projects you can edit (RLS). The Manager edits every project of the team,
  // so their payments always cover all of them, whatever the assignee filter shows above; others follow the filter.
  const paymentProjects = ctx.planner.role === 'manager' ? allRows : rows
  const titleById = new Map(paymentProjects.map((r) => [r.id, projectTitle(r.coupleNames, r.venueName)]))
  const payments: OverviewPayment[] = (paymentRows ?? [])
    .filter((p) => titleById.has(p.project_id))
    .map((p) => ({
      id: p.id,
      projectId: p.project_id,
      projectTitle: titleById.get(p.project_id)!,
      vendor: p.vendor_name,
      label: p.label,
      amount: Number(p.amount),
      due_date: p.due_date,
      paid_at: p.paid_at,
    }))

  // Phase 9 ordering: upcoming soonest-first, then undated, then past.
  const byDate = (a: ProjectRowData & { created_at?: string }, b: ProjectRowData & { created_at?: string }) => {
    const rank = (p: ProjectRowData) => (p.event_date === null ? 1 : daysUntil(p.event_date) < 0 ? 2 : 0)
    const ra = rank(a)
    const rb = rank(b)
    if (ra !== rb) return ra - rb
    if (ra === 0) return a.event_date!.localeCompare(b.event_date!)
    if (ra === 2) return b.event_date!.localeCompare(a.event_date!)
    return 0
  }

  // Mine = assigned to me. Team projects = every other project I can see: Public ones for everyone, plus
  // Private ones for the Manager (the database only returns Private projects to assigned people and the Manager).
  const mine = rows.filter((r) => r.assignees.some((a) => a.id === ctx.planner.id)).sort(byDate)
  const team = rows.filter((r) => !mine.includes(r)).sort(byDate)

  const renderRow = (r: ProjectRowData) => (
    <ProjectRow
      key={r.id}
      project={r}
      meId={ctx.planner.id}
      canAssign={canAssign}
      canToggleVisibility={r.access === 'edit' && (canAssign || r.creatorId === ctx.planner.id)}
      teammates={teammates ?? []}
      showPeople={(teammates ?? []).length > 1}
    />
  )

  // Tasks needing attention, shown on sign-in (migration 079): assigned to me, updated by someone else, due, or without an owner.
  const notices = await taskNotices(supabase, { userId: ctx.userId, plannerId: ctx.planner.id, role: ctx.planner.role, teamId: ctx.team.id }, madridToday()).catch(() => [])
  const tt = await getTranslations('Tasks')
  const noticeCount = (k: string) => notices.filter((n) => n.kind === k).length
  const noticeParts = [
    noticeCount('assigned') && tt('noticeAssigned', { count: noticeCount('assigned') }),
    noticeCount('updated') && tt('noticeUpdated', { count: noticeCount('updated') }),
    noticeCount('overdue') + noticeCount('today') && tt('noticeDue', { count: noticeCount('overdue') + noticeCount('today') }),
    noticeCount('needs_owner') && tt('noticeNeedsOwner', { count: noticeCount('needs_owner') }),
  ].filter(Boolean) as string[]

  return (
    <main className="px-4 sm:px-6 py-10">
      <div className="max-w-4xl 3xl:max-w-[80rem] mx-auto space-y-7">
        <h1 className="text-3xl font-semibold text-gray-900">{tx('myProjects')}</h1>

        {noticeParts.length > 0 && (
          <Link href="/planner/tasks" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100">
            <span className="font-medium">{tt('noticeTitle')}</span>
            <span>{noticeParts.join(' · ')}</span>
            <span className="ml-auto text-xs underline underline-offset-2">{tt('openMyTasks')}</span>
          </Link>
        )}

        <section data-tour="new-project">
          <NewProjectForm venues={venues ?? []} defaultOpen={mine.length === 0}>
            {canAssign && <AssigneeFilter teammates={teammates ?? []} value={assigneeFilter} meId={ctx.planner.id} />}
          </NewProjectForm>
        </section>

        <section data-tour="project-list">
          <h2 className="text-lg font-medium text-gray-900 mb-2">{tx('mine')} <span className="font-sans text-sm text-gray-400">{mine.length}</span></h2>
          <ul className="divide-y divide-gray-100 overflow-hidden bg-white rounded-2xl border border-gray-200 shadow-sm">
            {mine.map(renderRow)}
            {mine.length === 0 && (
              <li className="px-5 py-4 text-sm text-gray-400">{tx('noProjectsYet')}</li>
            )}
          </ul>
        </section>

        {(teammates ?? []).length > 1 && team.length > 0 && (
          <section>
            <h2 className="text-lg font-medium text-gray-900 mb-2">{tx('teamProjects')} <span className="font-sans text-sm text-gray-400">{team.length}</span></h2>
            <ul className="divide-y divide-gray-100 overflow-hidden bg-white rounded-2xl border border-gray-200 shadow-sm">
              {team.map(renderRow)}
            </ul>
          </section>
        )}

        <section data-tour="payments-overview">
          <h2 className="text-lg font-medium text-gray-900 mb-2">{tx('payments')} <span className="font-sans text-sm text-gray-400">{payments.length}</span></h2>
          <PaymentsOverview payments={payments} currency={ctx.team.currency} />
        </section>
      </div>
    </main>
  )
}
