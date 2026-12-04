import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import NewProjectForm from './NewProjectForm'
import ProjectRow from './ProjectRow'
import AssigneeFilter from './AssigneeFilter'
import PaymentsOverview from './PaymentsOverview'
import HomeTimeline from './HomeTimeline'
import NeedsAttention from './NeedsAttention'
import { daysUntil } from '@/lib/projectDates'
import { projectTitle } from '@/lib/projectTitle'
import { formatMoney, paymentStatus } from '@/lib/payments'
import { attentionText, buildAttention, loadOverview } from '@/lib/plannerOverview'

/**
 * Home (Home and My projects merged): what needs attention, my weddings as cards, the team's as rows,
 * the 12-month line and the payments calendar. One overview load; RLS decides what each planner gets.
 */
export default async function PlannerHomePage({ searchParams }: { searchParams: Promise<{ assignee?: string | string[] }> }) {
  const tx = await getTranslations('Planner')
  const to = await getTranslations('Overview')
  const tt = await getTranslations('Tasks')
  const locale = (await getLocale()) as Locale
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

  const o = await loadOverview(supabase, ctx, assigneeParam, tx)
  const money = (n: number) => formatMoney(n, ctx.team.currency, locale)

  const upcoming = o.rows.filter((r) => r.event_date !== null && daysUntil(r.event_date, o.today) >= 0)
  const overdueCount = o.payments.filter((p) => !p.paid_at && paymentStatus(p, o.today).kind === 'overdue').length
  const attention = buildAttention(o, null, attentionText(to), money)
  const summary = [to('summaryWeddings', { count: upcoming.length }), overdueCount > 0 && to('summaryOverdue', { count: overdueCount })].filter(Boolean).join(' · ')
  const unpaid = o.payments.filter((p) => !p.paid_at)
  const nextPayments = [...unpaid].sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, 5)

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
    <main className="px-4 sm:px-6 py-8">
      <div className="mx-auto max-w-6xl space-y-6 3xl:max-w-[100rem]">
        <section data-tour="new-project">
          <h1 className="mb-3 text-3xl font-semibold text-gray-900">{to('homeTitle')}</h1>
          <NewProjectForm venues={o.venues} defaultOpen={o.mine.length === 0 && o.team.length === 0}>
            {o.canAssign && <AssigneeFilter teammates={o.teammates} value={o.assigneeFilter} meId={ctx.planner.id} basePath="/planner" />}
          </NewProjectForm>
        </section>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-6">
            <section data-tour="project-list">
              <h2 className="mb-2 font-serif text-xl font-semibold text-gray-900">{tx('mine')} <span className="font-sans text-sm font-normal text-gray-400">{o.mine.length}</span></h2>
              {o.mine.length === 0 ? (
                <p className="rounded-2xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-400 shadow-sm">{tx('noProjectsYet')}</p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">{o.mine.map((r) => row(r, 'card'))}</ul>
              )}
            </section>

            {o.team.length > 0 && (
              <section>
                <h2 className="mb-2 font-serif text-xl font-semibold text-gray-900">{tx('teamProjects')} <span className="font-sans text-sm font-normal text-gray-400">{o.team.length}</span></h2>
                <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">{o.team.map((r) => row(r, 'row'))}</ul>
              </section>
            )}

            <section className="rounded-2xl border border-gray-200 bg-white px-4 py-4 shadow-sm sm:px-6">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="font-serif text-xl font-semibold text-gray-900">{to('timelineTitle')}</h2>
                {summary && <p className="text-xs text-gray-500">{summary}</p>}
              </div>
              <HomeTimeline
                today={o.today}
                weddings={o.rows.filter((r) => r.event_date).map((r) => ({ id: r.id, title: projectTitle(r.coupleNames, r.venueName), date: r.event_date! }))}
              />
            </section>

            <section id="payments-calendar" data-tour="payments-overview" className="min-w-0 scroll-mt-4">
              <h2 className="mb-2 font-serif text-xl font-semibold text-gray-900">{tx('payments')} <span className="font-sans text-sm font-normal text-gray-400">{o.payments.length}</span></h2>
              <PaymentsOverview payments={o.payments} currency={ctx.team.currency} />
            </section>
          </div>

          <div className="order-first space-y-6 xl:order-none">
            <div className="space-y-6 xl:sticky xl:top-4">
              <NeedsAttention
                title={to('attentionTitle')}
                items={attention}
                empty={to('attentionEmpty')}
                footer={o.notices.length > 0 ? { href: '/planner/tasks', label: tt('openMyTasks') } : undefined}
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
                  <a href="#payments-calendar" className="block border-t border-gray-100 px-4 py-2.5 text-xs text-brand-700 hover:bg-gray-50">{to('openCalendar')}</a>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
