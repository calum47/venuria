import Link from 'next/link'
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

  const [{ data: project }, { data: vendorOptions }, { data: vendorRows }, d, { data: links }, { data: teamVendors }] = await Promise.all([
    supabase.from('projects').select('id, event_date').eq('id', projectId).maybeSingle(),
    supabase.from('rental_companies').select('id, name').eq('is_vendor', true).order('name'),
    supabase.from('project_vendors').select('rental_company_id').eq('project_id', projectId),
    loadPaymentsData(supabase, projectId, ctx),
    supabase.rpc('team_vendor_links'),
    supabase.from('team_vendors').select('id, name, colour').eq('team_id', ctx.team.id).order('name'),
  ])
  const onThis = new Set(((links ?? []) as { vendor_id: string; project_id: string }[]).filter((l) => l.project_id === projectId).map((l) => l.vendor_id))
  const teamOnProject = ((teamVendors ?? []) as { id: string; name: string; colour: string }[]).filter((v) => onThis.has(v.id))
  if (!project) notFound()

  return (
    <main className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl space-y-5 3xl:max-w-[100rem]">
        <h1 className="text-3xl font-semibold tracking-tight text-gray-900">{t('pageTitle')}</h1>
        {teamOnProject.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {teamOnProject.map((v) => (
              <li key={v.id}>
                <Link href={`/planner/vendors/${v.id}`} className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1 text-sm text-gray-700 hover:border-brand-200 hover:text-gray-900">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: v.colour }} aria-hidden />
                  {v.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <ProjectVendors
          projectId={projectId}
          teamId={ctx.team.id}
          options={(vendorOptions ?? []) as { id: string; name: string }[]}
          addedIds={(vendorRows ?? []).map((r) => r.rental_company_id as string)}
          threads={d.props.threads.map((x) => ({ id: x.id, rental_company_id: x.rental_company_id, title: x.title, quantity: x.quantity })) as VendorThread[]}
        />
        {d.loadError && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{tp('loadError', { message: d.loadError })}</p>}
        <div id="documents" className="scroll-mt-20">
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
