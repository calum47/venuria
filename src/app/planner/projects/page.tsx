import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { addDays, countdownLabel, daysUntil, formatDate } from '@/lib/projectDates'
import { formatMoney, paymentStatus } from '@/lib/payments'
import { attentionText, buildAttention, loadOverview } from '@/lib/plannerOverview'
import NewProjectForm from '../NewProjectForm'
import ProjectRow from '../ProjectRow'
import AssigneeFilter from '../AssigneeFilter'
import NeedsAttention from '../NeedsAttention'
import StatTile from '../StatTile'

type Search = { assignee?: string | string[]; scope?: string | string[] }

/**
 * My projects: four numbers on top (what each counts is behind its ⓘ), a card per project assigned to me,
 * the rest of the team's projects below, and what needs attention beside them. Lead and Manager can switch
 * the numbers to the whole team. Everything comes from lib/plannerOverview.ts, so RLS decides what is shown.
 */
export default async function MyProjectsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const tx = await getTranslations('Planner')
  const to = await getTranslations('Overview')
  const tdates = await getTranslations('Dates')
  const locale = (await getLocale()) as Locale
  const sp = await searchParams
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)

  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{tx('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }

  const o = await loadOverview(supabase, ctx, sp.assignee, tx)
  const money = (n: number) => formatMoney(n, ctx.team.currency, locale)
  const teamScope = o.canAssign && sp.scope === 'team'
  const scoped = teamScope ? o.rows : o.mine
  const scopeIds = new Set(scoped.map((r) => r.id))

  // 1. Upcoming weddings
  const upcoming = scoped.filter((r) => r.event_date !== null && daysUntil(r.event_date, o.today) >= 0).sort((a, b) => a.event_date!.localeCompare(b.event_date!))
  const next = upcoming[0]

  // 2. Payments to pay (unpaid, projects I can edit: the payments list is already limited to those)
  const unpaid = o.payments.filter((p) => !p.paid_at && scopeIds.has(p.projectId))
  const overdue = unpaid.filter((p) => paymentStatus(p, o.today).kind === 'overdue')
  const soonLimit = addDays(o.today, 30)
  const dueSoon = unpaid.filter((p) => p.due_date >= o.today && p.due_date <= soonLimit)

  // 3. Open tasks: mine, or everything visible in the whole-team view
  const weekLimit = addDays(o.today, 7)
  const tasks = teamScope ? o.openTasks.filter((t) => scopeIds.has(t.projectId)) : o.openTasks.filter((t) => t.assigneeId === ctx.planner.id)
  const tasksSoon = tasks.filter((t) => t.dueDate && t.dueDate <= weekLimit).length
  const tasksUpdated = teamScope ? 0 : o.notices.filter((n) => n.kind === 'updated').length

  // 4. Guests confirmed, on upcoming projects
  const guestTotal = upcoming.reduce((n, r) => n + (r.stats?.guests ?? 0), 0)
  const guestYes = upcoming.reduce((n, r) => n + (r.stats?.attending ?? 0), 0)
  const guestReview = upcoming.reduce((n, r) => n + (r.stats?.toReview ?? 0), 0)

  const attention = buildAttention(o, scopeIds, attentionText(to), money)
  const nextPayments = [...unpaid].sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 4)
  const scopeLink = (scope: 'mine' | 'team') => {
    const q = new URLSearchParams()
    if (o.assigneeFilter) q.set('assignee', o.assigneeFilter)
    if (scope === 'team') q.set('scope', 'team')
    const s = q.toString()
    return `/planner/projects${s ? `?${s}` : ''}`
  }
  const pill = (on: boolean) => `rounded-full px-3 py-1 text-xs ${on ? 'bg-brand-600 text-white' : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`

  const row = (r: (typeof o.rows)[number], variant: 'row' | 'card') => (
    <ProjectRow
      key={r.id}
      project={r}
      meId={ctx.planner.id}
      canAssign={o.canAssign}
      canToggleVisibility={r.access === 'edit' && (o.canAssign || r.creatorId === ctx.planner.id)}
      teammates={o.teammates}
      showPeople={o.teammates.length > 1}
      variant={variant}
      currency={ctx.team.currency}
    />
  )

  return (
    <main className="px-4 sm:px-6 py-8 sm:py-10">
      <div className="mx-auto max-w-5xl space-y-6 3xl:max-w-[88rem]">
        <div className="space-y-3">
          <h1 className="text-3xl font-semibold text-gray-900">{tx('myProjects')}</h1>
          <NewProjectForm venues={o.venues} defaultOpen={o.mine.length === 0}>
            {o.canAssign && <AssigneeFilter teammates={o.teammates} value={o.assigneeFilter} meId={ctx.planner.id} basePath="/planner/projects" />}
          </NewProjectForm>
        </div>

        {o.canAssign && (
          <div className="flex items-center gap-2" role="group" aria-label={to('scopeLabel')}>
            <Link href={scopeLink('mine')} className={pill(!teamScope)} aria-current={!teamScope ? 'true' : undefined}>{to('scopeMine')}</Link>
            <Link href={scopeLink('team')} className={pill(teamScope)} aria-current={teamScope ? 'true' : undefined}>{to('scopeTeam')}</Link>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label={to('tileWeddings')}
            value={upcoming.length}
            sub={next ? `${to('tileNext', { date: formatDate(next.event_date!, locale) })} · ${countdownLabel(next.event_date!, tdates).toLowerCase()}` : to('tileNone')}
            info={to('tileWeddingsInfo')}
          />
          <StatTile
            label={to('tilePayments')}
            value={money(unpaid.reduce((n, p) => n + p.amount, 0))}
            sub={overdue.length > 0 ? `${to('tileOverdue', { count: overdue.length })} · ${to('tileDue30', { count: dueSoon.length })}` : unpaid.length ? to('tileDue30', { count: dueSoon.length }) : to('tileNothingToPay')}
            subTone={overdue.length > 0 ? 'text-red-600' : 'text-gray-500'}
            info={to('tilePaymentsInfo')}
          />
          <StatTile
            label={teamScope ? to('tileTasksTeam') : to('tileTasks')}
            value={tasks.length}
            sub={tasks.length === 0 ? to('tileNone') : [tasksSoon > 0 && to('tileTasksSoon', { count: tasksSoon }), tasksUpdated > 0 && to('tileTasksUpdated', { count: tasksUpdated })].filter(Boolean).join(' · ') || to('tileTasksCalm')}
            subTone={tasksSoon > 0 ? 'text-amber-700' : 'text-gray-500'}
            info={teamScope ? to('tileTasksTeamInfo') : to('tileTasksInfo')}
          />
          <StatTile
            label={to('tileGuests')}
            value={
              <>
                {guestYes}
                <span className="font-sans text-sm font-normal text-gray-400"> / {guestTotal}</span>
              </>
            }
            sub={guestReview > 0 ? to('tileGuestsReview', { count: guestReview }) : to('tileGuestsCalm')}
            subTone={guestReview > 0 ? 'text-amber-700' : 'text-gray-500'}
            info={to('tileGuestsInfo')}
          />
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-6">
            <section>
              <h2 className="mb-2 font-serif text-xl font-semibold text-gray-900">{tx('mine')} <span className="font-sans text-sm font-normal text-gray-400">{o.mine.length}</span></h2>
              {o.mine.length === 0 ? (
                <p className="rounded-2xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-400 shadow-sm">{tx('noProjectsYet')}</p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">{o.mine.map((r) => row(r, 'card'))}</ul>
              )}
            </section>

            {o.teammates.length > 1 && o.team.length > 0 && (
              <section>
                <h2 className="mb-2 font-serif text-xl font-semibold text-gray-900">{tx('teamProjects')} <span className="font-sans text-sm font-normal text-gray-400">{o.team.length}</span></h2>
                <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">{o.team.map((r) => row(r, 'row'))}</ul>
              </section>
            )}
          </div>

          <div className="order-first space-y-6 xl:order-none">
            <NeedsAttention
              title={to('attentionTitle')}
              items={attention}
              empty={to('attentionEmpty')}
              footer={o.notices.length > 0 ? { href: '/planner/tasks', label: (await getTranslations('Tasks'))('openMyTasks') } : undefined}
            />
            <section>
              <h2 className="mb-2 font-serif text-xl font-semibold text-gray-900">{to('upcomingPayments')}</h2>
              <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                {nextPayments.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-gray-400">{to('noPaymentsDue')}</p>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {nextPayments.map((p) => (
                      <li key={p.id}>
                        <Link href={`/planner/projects/${p.projectId}/payments`} className="flex items-start gap-3 px-4 py-2.5 text-sm hover:bg-gray-50">
                          <span className="w-12 shrink-0 pt-0.5 text-xs text-gray-500">{new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(`${p.due_date}T12:00:00`))}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-gray-900">{p.vendor}</span>
                            <span className="block truncate text-xs text-gray-400">{p.projectTitle} · {p.label}</span>
                          </span>
                          <span className={`shrink-0 tabular-nums ${paymentStatus(p, o.today).kind === 'overdue' ? 'text-red-700' : 'text-gray-700'}`}>{money(p.amount)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href="/planner" className="block border-t border-gray-100 px-4 py-2.5 text-xs text-brand-700 hover:bg-gray-50">{to('openCalendar')}</Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  )
}
