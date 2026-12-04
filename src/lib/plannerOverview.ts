import type { SupabaseClient } from '@supabase/supabase-js'
import type { PlannerContext } from '@/lib/supabase/plannerContext'
import type { Tr } from '@/i18n/types'
import { daysUntil } from '@/lib/projectDates'
import { projectTitle } from '@/lib/projectTitle'
import { taskNotices, type TaskNotice } from '@/lib/taskNotices'
import { madridToday } from '@/lib/rsvp'
import { paymentStatus } from '@/lib/payments'
import type { ProjectRowData, ProjectStats } from '@/app/planner/ProjectRow'
import type { OverviewPayment } from '@/app/planner/PaymentsOverview'

/**
 * What Home (/planner) and My projects (/planner/projects) both show. Server-side, with the planner's own session:
 * RLS decides every row, so nothing here widens access.
 *   - Member: projects they are assigned to (edit), plus the team's Public ones (view only)
 *   - Lead: every Public team project and their own (edit)
 *   - Manager: every team project (edit)
 * Payments exist only on projects the planner can edit. Tasks are the planner's own (Member) or all visible ones (Lead/Manager).
 */

export type OpenTask = { projectId: string; assigneeId: string; dueDate: string | null }

export type Overview = {
  ctx: PlannerContext
  today: string
  canAssign: boolean
  venues: { id: string; name: string }[]
  teammates: { id: string; name: string }[]
  /** Every project the planner can see, before the assignee filter. */
  allRows: ProjectRowData[]
  /** After the assignee filter. */
  rows: ProjectRowData[]
  assigneeFilter: string
  /** Assigned to me, soonest first (undated, then past, last). */
  mine: ProjectRowData[]
  team: ProjectRowData[]
  payments: OverviewPayment[]
  notices: TaskNotice[]
  openTasks: OpenTask[]
}

// Upcoming first (soonest), then undated, then past (most recent first).
const byDate = (a: ProjectRowData, b: ProjectRowData) => {
  const rank = (p: ProjectRowData) => (p.event_date === null ? 1 : daysUntil(p.event_date) < 0 ? 2 : 0)
  const ra = rank(a)
  const rb = rank(b)
  if (ra !== rb) return ra - rb
  if (ra === 0) return a.event_date!.localeCompare(b.event_date!)
  if (ra === 2) return b.event_date!.localeCompare(a.event_date!)
  return 0
}

const STATS_LIMIT = 40
const GUEST_PAGE = 1000

export async function loadOverview(
  supabase: SupabaseClient,
  ctx: PlannerContext,
  assigneeParam: string | string[] | undefined,
  tx: Tr,
): Promise<Overview> {
  const today = madridToday()
  const canAssign = ctx.planner.role === 'manager' || ctx.planner.role === 'lead'

  const [{ data: venues }, { data: projects }, { data: teammates }, { data: assigneeRows }, { data: paymentRows }, { data: taskRows }] =
    await Promise.all([
      supabase.from('venues').select('id, name').order('name'),
      // Own team only: a login that is also a vendor can read projects it was added to as a vendor (RLS), but those belong on the vendor side.
      supabase.from('projects').select('id, status, event_date, due_by, created_at, planner_id, visibility, couple_names, venues(name)').eq('team_id', ctx.team.id),
      supabase.from('planners').select('id, name').eq('team_id', ctx.team.id).order('name'),
      supabase.from('project_assignees').select('project_id, planner_id'),
      supabase.from('project_payments').select('id, project_id, vendor_name, label, amount, due_date, paid_at'),
      supabase.from('project_tasks').select('project_id, assignee_id, due_date').neq('status', 'done').limit(2000),
    ])

  const nameById = new Map<string, string>((teammates ?? []).map((t) => [t.id, t.name]))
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

  // Lead/Manager filter by assignee. Members never get one. Only a real teammate id counts.
  const assigneeFilter =
    canAssign && typeof assigneeParam === 'string' && (teammates ?? []).some((t) => t.id === assigneeParam) ? assigneeParam : ''
  const rows = assigneeFilter ? allRows.filter((r) => r.assignees.some((a) => a.id === assigneeFilter)) : allRows

  // Payments are only readable on projects you can edit (RLS). The assignee filter narrows the project lists only:
  // payments, the timeline and "Needs attention" always cover every project you can see.
  const paymentProjects = allRows.filter((r) => r.access === 'edit')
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

  const openTasks: OpenTask[] = (taskRows ?? []).map((t) => ({ projectId: t.project_id as string, assigneeId: t.assignee_id as string, dueDate: (t.due_date as string | null) ?? null }))

  // Per-project numbers shown on the cards. Guests are counted (not downloaded) for upcoming projects only.
  const upcoming = [...allRows].filter((r) => r.event_date === null || daysUntil(r.event_date, today) >= 0).sort(byDate).slice(0, STATS_LIMIT)
  // One paged read of three small columns for all upcoming projects, instead of three count queries per project
  // (up to 120 requests before). Pages of 1000 rows: the API's row cap.
  const guestCounts = new Map<string, { guests: number; attending: number; toReview: number }>()
  const loadGuestCounts = async () => {
    const ids = upcoming.map((r) => r.id)
    if (ids.length === 0) return
    for (let from = 0; ; from += GUEST_PAGE) {
      const { data, error } = await supabase
        .from('guests')
        .select('id, project_id, rsvp_status, rsvp_needs_review')
        .in('project_id', ids)
        .neq('invitation_status', 'rejected')
        .order('id')
        .range(from, from + GUEST_PAGE - 1)
      if (error || !data) return
      for (const g of data) {
        const c = guestCounts.get(g.project_id) ?? { guests: 0, attending: 0, toReview: 0 }
        c.guests++
        if (g.rsvp_status === 'attending') c.attending++
        if (g.rsvp_needs_review) c.toReview++
        guestCounts.set(g.project_id, c)
      }
      if (data.length < GUEST_PAGE) return
    }
  }
  const [, notices] = await Promise.all([
    loadGuestCounts(),
    taskNotices(supabase, { userId: ctx.userId, plannerId: ctx.planner.id, role: ctx.planner.role, teamId: ctx.team.id }, today).catch(() => []),
  ])
  // A project with no guests yet still shows "0 / 0" the way the per-project counts did.
  for (const r of upcoming) if (!guestCounts.has(r.id)) guestCounts.set(r.id, { guests: 0, attending: 0, toReview: 0 })

  for (const r of allRows) {
    const g = guestCounts.get(r.id)
    const mineP = payments.filter((p) => p.projectId === r.id && !p.paid_at)
    const stats: ProjectStats = {
      guests: g?.guests ?? null,
      attending: g?.attending ?? 0,
      toReview: g?.toReview ?? 0,
      openTasks: openTasks.filter((t) => t.projectId === r.id).length,
      overdue: r.access === 'edit' ? mineP.filter((p) => paymentStatus(p, today).kind === 'overdue').length : null,
      nextPayment:
        r.access === 'edit'
          ? mineP.filter((p) => p.due_date >= today).sort((a, b) => a.due_date.localeCompare(b.due_date)).map((p) => ({ date: p.due_date, amount: p.amount }))[0] ?? null
          : null,
    }
    r.stats = stats
  }

  const mine = rows.filter((r) => r.assignees.some((a) => a.id === ctx.planner.id)).sort(byDate)
  const team = rows.filter((r) => !mine.includes(r)).sort(byDate)

  return {
    ctx,
    today,
    canAssign,
    venues: venues ?? [],
    teammates: teammates ?? [],
    allRows,
    rows,
    assigneeFilter,
    mine,
    team,
    payments,
    notices,
    openTasks,
  }
}

export { byDate as sortProjectsByDate }

// ── "Needs attention" ────────────────────────────────────────────────────────

export type AttentionItem = {
  key: string
  tone: 'red' | 'amber' | 'info'
  text: string
  sub?: string
  href: string
  /** Right-aligned figure, e.g. the overdue amount. */
  amount?: string
  /** An overdue payment: Home offers "Mark paid" right on the item. */
  paymentId?: string
}

export type AttentionText = {
  paymentOverdue: (vendor: string) => string
  /** "3 days overdue" */
  overdueFor: (days: number) => string
  planOverdue: (days: number) => string
  planSoon: (days: number) => string
  rsvpReview: (count: number) => string
  task: (n: TaskNotice) => string
}

/**
 * The few things worth opening first, most urgent first: overdue payments, due or updated tasks, plans due soon, RSVPs to review.
 * Only projects the planner can see are inputs, and payments/tasks are already limited by RLS, so nothing leaks.
 */
export function buildAttention(
  o: Pick<Overview, 'rows' | 'payments' | 'notices' | 'today'>,
  scopeIds: Set<string> | null,
  text: AttentionText,
  money: (n: number) => string,
  limit = 8,
): AttentionItem[] {
  const inScope = (id: string) => !scopeIds || scopeIds.has(id)
  const titleOf = new Map(o.rows.map((r) => [r.id, projectTitle(r.coupleNames, r.venueName)]))
  const items: AttentionItem[] = []

  for (const p of o.payments) {
    if (p.paid_at || !inScope(p.projectId)) continue
    const st = paymentStatus(p, o.today)
    if (st.kind === 'overdue') {
      items.push({ key: `pay-${p.id}`, tone: 'red', text: text.paymentOverdue(p.vendor), sub: `${p.projectTitle} · ${text.overdueFor(st.days)}`, href: `/planner/projects/${p.projectId}/payments`, amount: money(p.amount), paymentId: p.id })
    }
  }
  for (const n of o.notices) {
    if (!inScope(n.projectId)) continue
    items.push({ key: `task-${n.taskId}-${n.kind}`, tone: n.kind === 'overdue' || n.kind === 'today' ? 'amber' : 'info', text: text.task(n), sub: titleOf.get(n.projectId), href: `/planner/projects/${n.projectId}/tasks` })
  }
  for (const r of o.rows) {
    if (!inScope(r.id) || r.access !== 'edit') continue
    if (r.due_by && (r.event_date === null || daysUntil(r.event_date, o.today) >= 0)) {
      const d = daysUntil(r.due_by, o.today)
      if (d < 0) items.push({ key: `due-${r.id}`, tone: 'red', text: text.planOverdue(-d), sub: titleOf.get(r.id), href: `/planner/projects/${r.id}` })
      else if (d <= 3) items.push({ key: `due-${r.id}`, tone: 'amber', text: text.planSoon(d), sub: titleOf.get(r.id), href: `/planner/projects/${r.id}` })
    }
    if (r.stats && r.stats.toReview > 0) {
      items.push({ key: `rsvp-${r.id}`, tone: 'info', text: text.rsvpReview(r.stats.toReview), sub: titleOf.get(r.id), href: `/planner/projects/${r.id}/guests` })
    }
  }
  const order = { red: 0, amber: 1, info: 2 }
  return items.sort((a, b) => order[a.tone] - order[b.tone]).slice(0, limit)
}

/** The wording for each kind of item, from the "Overview" messages. */
export function attentionText(to: Tr): AttentionText {
  return {
    paymentOverdue: (vendor) => to('attPaymentOverdue', { vendor }),
    overdueFor: (days) => to('attOverdueFor', { count: days }),
    planOverdue: (days) => to('attPlanOverdue', { count: days }),
    planSoon: (days) => to('attPlanSoon', { count: days }),
    rsvpReview: (count) => to('attRsvpReview', { count }),
    task: (n) => to(`attTask_${n.kind}`, { title: n.title }),
  }
}
