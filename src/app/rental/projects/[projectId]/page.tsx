import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { HubIcon, type HubIconName } from '@/components/brand/HubIcon'
import { loadVendorProjectOnce } from './loadVendorProject'

/** Overview of a project a vendor was added to: where things stand in each section, read-only. No guests or payments. */
export default async function VendorProjectOverviewPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const vendorProject = await loadVendorProjectOnce(projectId)
  if (!vendorProject) return null // the layout already says there is no access
  const { ctx } = vendorProject
  const t = await getTranslations('VendorProjects')
  const th = await getTranslations('Hub')
  const tn = await getTranslations('ProjectNav')
  const supabase = await createClient()

  const [{ data: placed }, { count: blockCount }, { count: pending }, { count: docCount }] = await Promise.all([
    supabase.from('layout_objects').select('room_id, catalog_item_id').eq('project_id', projectId),
    supabase.from('timetable_blocks').select('id', { count: 'exact', head: true }).eq('project_id', projectId),
    supabase.from('project_item_sources').select('catalog_item_id', { count: 'exact', head: true })
      .eq('project_id', projectId).eq('rental_company_id', ctx.companyId).eq('status', 'pending'),
    supabase.from('project_documents').select('id', { count: 'exact', head: true }).eq('project_id', projectId),
  ])
  const areas = new Set((placed ?? []).map((o) => o.room_id as string)).size
  const items = new Set((placed ?? []).map((o) => o.catalog_item_id as string)).size
  const base = `/rental/projects/${projectId}`

  const lines: { key: string; icon: HubIconName; title: string; hint: string; href: string; tone?: string }[] = [
    { key: 'plan', icon: 'editor', title: tn('floorPlan'), hint: th('floorPlanHint', { count: areas }), href: `/editor/${projectId}` },
    {
      key: 'materials', icon: 'summary', title: tn('materials'),
      hint: (pending ?? 0) > 0 ? `${t('materialsLine', { count: items })} · ${t('requestsWaiting', { count: pending ?? 0 })}` : t('materialsLine', { count: items }),
      href: `${base}/materials`, tone: (pending ?? 0) > 0 ? 'text-amber-700' : undefined,
    },
    { key: 'timetable', icon: 'timetable', title: tn('timetable'), hint: !blockCount ? th('timetableEmpty') : th('blocksScheduled', { count: blockCount }), href: `${base}/timetable` },
    { key: 'documents', icon: 'documents', title: tn('documents'), hint: t('docsLine', { count: docCount ?? 0 }), href: `${base}/documents` },
  ]

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5 3xl:max-w-[100rem]">
        <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">{t('readOnlyNote')}</p>
        <section className="max-w-3xl">
          <h2 className="mb-2 font-serif text-xl font-semibold text-gray-900">{th('sectionsTitle')}</h2>
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            {lines.map((l) => (
              <li key={l.key}>
                <Link href={l.href} className="group flex items-center gap-3 px-4 py-3 text-sm hover:bg-gray-50">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600"><HubIcon name={l.icon} className="h-4 w-4" /></span>
                  <span className="w-40 shrink-0 font-medium text-gray-900">{l.title}</span>
                  <span className={`min-w-0 flex-1 truncate ${l.tone ?? 'text-gray-500'}`}>{l.hint}</span>
                  <span aria-hidden className="text-gray-300 group-hover:text-gray-500">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
