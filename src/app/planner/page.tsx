import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import NewProjectForm from './NewProjectForm'
import ProjectRow from './ProjectRow'
import AssigneeFilter from './AssigneeFilter'
import PaymentsOverview from './PaymentsOverview'
import HomeTimeline from './HomeTimeline'
import NeedsAttention from './NeedsAttention'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { daysUntil } from '@/lib/projectDates'
import { projectTitle } from '@/lib/projectTitle'
import { formatMoney, paymentStatus } from '@/lib/payments'
import { attentionText, buildAttention, loadOverview, sortProjectsByDate } from '@/lib/plannerOverview'
import GettingStarted from '@/components/onboarding/GettingStarted'
import { plannerGuide } from '@/lib/gettingStartedServer'
import { roleState } from '@/lib/gettingStarted'

/**
 * Home: where signing in and the Venuria logo lead. A 12-month line of weddings, what needs attention,
 * every project the planner can see, and the payments calendar. RLS decides what each planner gets
 * (see lib/plannerOverview.ts); a planner who may edit a project can edit it from here too.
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

  const { data: { user } } = await supabase.auth.getUser()
  const guide = roleState(user?.user_metadata, 'planner')
  const [o, guideSteps] = await Promise.all([
    loadOverview(supabase, ctx, assigneeParam, tx),
    guide.hidden ? Promise.resolve([]) : plannerGuide(supabase, ctx),
  ])
  const money = (n: number) => formatMoney(n, ctx.team.currency, locale)

  const upcoming = o.rows.filter((r) => r.event_date !== null && daysUntil(r.event_date, o.today) >= 0)
  const overdueCount = o.payments.filter((p) => !p.paid_at && paymentStatus(p, o.today).kind === 'overdue').length
  const attention = buildAttention(o, null, attentionText(to), money)
  const list = [...o.rows].sort(sortProjectsByDate)
  const summary = [to('summaryWeddings', { count: upcoming.length }), overdueCount > 0 && to('summaryOverdue', { count: overdueCount })].filter(Boolean).join(' · ')

  return (
    <main className="px-4 sm:px-6 py-8 sm:py-10">
      <div className="mx-auto max-w-5xl space-y-6 3xl:max-w-[88rem]">
        {guideSteps.length > 0 && <GettingStarted role="planner" steps={guideSteps} initial={guide} name={ctx.planner.name} />}

        <section id="new-project" data-tour="new-project" className="scroll-mt-4">
          <h1 className="mb-3 text-3xl font-semibold text-gray-900">{to('homeTitle')}</h1>
          <NewProjectForm venues={o.venues} defaultOpen={o.mine.length === 0}>
            {o.canAssign && <AssigneeFilter teammates={o.teammates} value={o.assigneeFilter} meId={ctx.planner.id} basePath="/planner" />}
          </NewProjectForm>
        </section>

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

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="order-first xl:order-none xl:col-start-2 xl:row-span-2 xl:row-start-1">
            <div className="xl:sticky xl:top-4">
              <NeedsAttention
                title={to('attentionTitle')}
                items={attention}
                empty={to('attentionEmpty')}
                footer={o.notices.length > 0 ? { href: '/planner/tasks', label: tt('openMyTasks') } : undefined}
              />
            </div>
          </div>

          <section data-tour="project-list" className="min-w-0">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <h2 className="font-serif text-xl font-semibold text-gray-900">{to('projectsTitle')} <span className="font-sans text-sm font-normal text-gray-400">{list.length}</span></h2>
              <Link href="/planner/projects" className="text-xs text-brand-700 hover:underline">{to('openMyProjects')}</Link>
            </div>
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              {list.map((r) => (
                <ProjectRow
                  key={r.id}
                  project={r}
                  meId={ctx.planner.id}
                  canAssign={o.canAssign}
                  canToggleVisibility={r.access === 'edit' && (o.canAssign || r.creatorId === ctx.planner.id)}
                  teammates={o.teammates}
                  showPeople={o.teammates.length > 1}
                  currency={ctx.team.currency}
                />
              ))}
              {list.length === 0 && <li className="px-5 py-4 text-sm text-gray-400">{tx('noProjectsYet')}</li>}
            </ul>
          </section>

          <section data-tour="payments-overview" className="min-w-0">
            <h2 className="mb-2 font-serif text-xl font-semibold text-gray-900">{tx('payments')} <span className="font-sans text-sm font-normal text-gray-400">{o.payments.length}</span></h2>
            <PaymentsOverview payments={o.payments} currency={ctx.team.currency} />
          </section>
        </div>
      </div>
    </main>
  )
}
