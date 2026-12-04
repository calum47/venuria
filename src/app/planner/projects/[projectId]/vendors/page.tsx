import { notFound, redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { getProjectAccessCached } from '@/lib/projectHeader'
import ProjectVendors, { type VendorThread } from '../ProjectVendors'
import PaymentsApp from '../payments/PaymentsApp'
import { loadPaymentsData } from '../payments/loadPaymentsData'

/**
 * Everything about this wedding's vendors in one place: who is on the project and what was asked of them (top),
 * then their proposals, the notes thread, contracts and other documents (below). Was split between the hub and Payments.
 */
export default async function ProjectVendorsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const t = await getTranslations('ProjectVendors')
  const tp = await getTranslations('Pay')
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) notFound()
  if ((await getProjectAccessCached(projectId)) !== 'edit') redirect(`/planner/projects/${projectId}`)

  const [{ data: project }, { data: vendorOptions }, { data: vendorRows }, d] = await Promise.all([
    supabase.from('projects').select('id, event_date').eq('id', projectId).maybeSingle(),
    supabase.from('rental_companies').select('id, name').eq('is_vendor', true).order('name'),
    supabase.from('project_vendors').select('rental_company_id').eq('project_id', projectId),
    loadPaymentsData(supabase, projectId, ctx),
  ])
  if (!project) notFound()

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5 3xl:max-w-[100rem]">
        <h1 className="text-3xl font-semibold tracking-tight text-gray-900">{t('pageTitle')}</h1>
        <ProjectVendors
          projectId={projectId}
          teamId={ctx.team.id}
          options={(vendorOptions ?? []) as { id: string; name: string }[]}
          addedIds={(vendorRows ?? []).map((r) => r.rental_company_id as string)}
          threads={d.props.threads.map((x) => ({ id: x.id, rental_company_id: x.rental_company_id, title: x.title, quantity: x.quantity })) as VendorThread[]}
        />
        {d.loadError && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{tp('loadError', { message: d.loadError })}</p>}
        <div id="documents" className="scroll-mt-4">
          <PaymentsApp
            projectId={projectId}
            teamId={ctx.team.id}
            currency={ctx.team.currency}
            eventDate={project.event_date as string | null}
            initialView="list"
            mode="documents"
            {...d.props}
            canLinkVendor={ctx.planner.role !== 'member'}
          />
        </div>
      </div>
    </main>
  )
}
