import SectionTabs, { moneyTabs } from '@/components/project/SectionTabs'
import {  getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { loadPaymentsData } from './loadPaymentsData'
import { getProjectAccessCached } from '@/lib/projectHeader'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import PaymentsApp from './PaymentsApp'

type Params = { projectId: string }

/** Money → Payments: due dates, paid dates, receipts. Planner team only. Currency comes from the team (teams.currency). Documents are under Vendors. */
export default async function PaymentsPage({
  params,
  searchParams,
}: {
  params: Promise<Params>
  searchParams: Promise<{ view?: string | string[]; tab?: string | string[] }>
}) {
  const { projectId } = await params
  const { view, tab } = await searchParams
  const supabase = await createClient()
  const t = await getTranslations('Pay')
  const tn = await getTranslations('ProjectNav')
  const ctx = await getPlannerContext(supabase)
  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{(await getTranslations('Planner'))('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }

  // Money is for people who can edit the project: view-only people are sent back to the Overview.
  if ((await getProjectAccessCached(projectId)) !== 'edit') redirect(`/planner/projects/${projectId}`)
  // Documents and vendor threads moved to the Vendors section; old links (bell, bookmarks) land there.
  if (tab === 'documents') redirect(`/planner/projects/${projectId}/vendors`)

  const { data: project } = await supabase
    .from('projects')
    .select('id, event_date, couple_names, venues(name)')
    .eq('id', projectId)
    .maybeSingle()
  if (!project) notFound()

  const d = await loadPaymentsData(supabase, projectId, ctx)

  return (
    <main className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="max-w-6xl 3xl:max-w-[100rem] mx-auto space-y-5">
        <SectionTabs label={tn('money')} tabs={moneyTabs(projectId, 'payments', tn)} />
        <h1 className="sr-only">{tn('viewPayments')}</h1>

        {d.loadError && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {t('loadError', { message: d.loadError })}
          </p>
        )}

        <PaymentsApp
          projectId={projectId}
          teamId={ctx.team.id}
          currency={ctx.team.currency}
          eventDate={project.event_date}
          initialView={view === 'calendar' ? 'calendar' : 'list'}
          mode="payments"
          {...d.props}
          canLinkVendor={ctx.planner.role !== 'member'}
        />
      </div>
    </main>
  )
}
