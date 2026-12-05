import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import NewProjectForm from './NewProjectForm'
import ProjectRow from './ProjectRow'
import AssigneeFilter from './AssigneeFilter'
import HomeTimeline from './HomeTimeline'
import NeedsAttention from './NeedsAttention'
import { daysUntil } from '@/lib/projectDates'
import { projectTitle } from '@/lib/projectTitle'
import { formatMoney, paymentStatus } from '@/lib/payments'
import { attentionText, buildAttention, loadOverview } from '@/lib/plannerOverview'
import InfoTip from '@/components/ui/InfoTip'
import GettingStarted from '@/components/onboarding/GettingStarted'
import { plannerGuide } from '@/lib/gettingStartedServer'
import { roleState } from '@/lib/gettingStarted'

const HOME_LIMIT = 5

/**
 * Home: the 12-month wedding line on top; below it the projects on the left (by wedding date; the only part the assignee
 * filter narrows) and, on the right, "Needs attention" above the next payments (5 each, "See more" opens the full list). One overview load; RLS decides what each planner gets.
 */
export default async function PlannerHomePage({ searchParams }: { searchParams: Promise<{ assignee?: string | string[] }> }) {
  const tx = await getTranslations('Planner')
  const to = await getTranslations('Overview')
  const tip = await getTranslations('Tips')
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

  const { data: { user } } = await supabase.auth.getUser()
  const guide = roleState(user?.user_metadata, 'planner')
  const [o, guideSteps] = await Promise.all([
    loadOverview(supabase, ctx, assigneeParam, tx),
    guide.hidden ? Promise.resolve([]) : plannerGuide(supabase, ctx),
  ])
  const money = (n: number) => formatMoney(n, ctx.team.currency, locale)

  const upcoming = o.allRows.filter((r) => r.event_date !== null && daysUntil(r.event_date, o.today) >= 0)
  const overdueCount = o.payments.filter((p) => !p.paid_at && paymentStatus(p, o.today).kind === 'overdue').length
  const attention = buildAttention(o, null, attentionText(to), money, Infinity)
  const summary = [to('summaryWeddings', { count: upcoming.length }), overdueCount > 0 && to('summaryOverdue', { count: overdueCount })].filter(Boolean).join(' · ')
  const unpaid = o.payments.filter((p) => !p.paid_at)
  const nextPayments = [...unpaid].sort((a, b) => a.due_date.localeCompare(b.due_date)).slice(0, HOME_LIMIT)
  const dayMonth = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' })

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
    <main className="px-4 py-6 sm:px-6">
      <h1 className="sr-only">{to('homeTitle')}</h1>
      <div className="mx-auto max-w-6xl space-y-6 3xl:max-w-[100rem]">
        {guideSteps.length > 0 && <GettingStarted role="planner" steps={guideSteps} initial={guide} name={ctx.planner.name} />}

        <section className="rounded-2xl border border-gray-200 bg-white px-4 py-4 shadow-sm sm:px-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="font-serif text-xl font-semibold text-gray-900">{to('timelineTitle')}</h2>
            {summary && <p className="text-xs text-gray-500">{summary}</p>}
          </div>
          <HomeTimeline
            today={o.today}
            weddings={o.allRows.filter((r) => r.event_date).map((r) => ({ id: r.id, title: projectTitle(r.coupleNames, r.venueName), date: r.event_date! }))}
          />
        </section>

        {/* Weddings on the left, by wedding date; what needs doing (attention, then payments) on the right. */}
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section id="new-project" className="scroll-mt-4 space-y-3">
            <NewProjectForm venues={o.venues} defaultOpen={o.mine.length === 0 && o.team.length === 0}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <h2 className="font-serif text-2xl font-semibold text-gray-900">{tx('projectsTitle')}</h2>
                {o.canAssign && <AssigneeFilter teammates={o.teammates} value={o.assigneeFilter} meId={ctx.planner.id} basePath="/planner" />}
              </div>
            </NewProjectForm>
            <div className="space-y-5">
              <div>
                {o.team.length > 0 && <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">{tx('mine')} <span className="text-gray-400">{o.mine.length}</span></h3>}
                {o.mine.length === 0 ? (
                  <p className="rounded-2xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-400 shadow-sm">{tx('noProjectsYet')}</p>
                ) : (
                  <ul className="space-y-3">{o.mine.map((r) => row(r, 'card'))}</ul>
                )}
              </div>
              {o.team.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">{tx('teamProjects')} <span className="text-gray-400">{o.team.length}</span></h3>
                  <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">{o.team.map((r) => row(r, 'row'))}</ul>
                </div>
              )}
            </div>
          </section>
          {/* On a phone (one column) attention and payments stay above the projects, as before. */}
          <div className="order-first space-y-6 lg:order-none">
            <NeedsAttention
              title={to('attentionTitle')}
              items={attention.slice(0, HOME_LIMIT)}
              total={attention.length}
              empty={to('attentionEmpty')}
              tip={<InfoTip text={tip('homeAttention')} />}
              footer={attention.length > HOME_LIMIT ? { href: '/planner/attention', label: to('seeAllCount', { count: attention.length }) } : undefined}
            />
            <section>
              <h2 className="mb-2 flex items-center gap-2 font-serif text-xl font-semibold text-gray-900">
                <span>{to('upcomingPayments')} {unpaid.length > 0 && <span className="font-sans text-sm font-normal text-gray-400">{unpaid.length}</span>}</span>
                <InfoTip text={tip('homePayments')} />
              </h2>
              <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                {nextPayments.length === 0 ? (
                  <p className="px-4 py-4 text-sm text-gray-400">{to('noPaymentsDue')}</p>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {nextPayments.map((p) => (
                      <li key={p.id}>
                        <Link href={`/planner/projects/${p.projectId}/payments`} className="flex items-start gap-3 px-4 py-2.5 text-sm hover:bg-gray-50">
                          <span className="w-12 shrink-0 pt-0.5 text-xs text-gray-500">{dayMonth.format(new Date(`${p.due_date}T12:00:00`))}</span>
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
                <Link href="/planner/payments" className="block border-t border-gray-100 px-4 py-2.5 text-xs text-brand-700 hover:bg-gray-50">{to('seeMore')}</Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  )
}
