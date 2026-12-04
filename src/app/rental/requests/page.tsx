import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getVendorContext } from '@/lib/supabase/vendorContext'
import { projectTitle } from '@/lib/projectTitle'
import VendorShell from '@/components/vendor/VendorShell'
import RequestRow, { type RequestItem } from './RequestRow'

/** A planner asks this vendor for N of an item for a project; here the vendor accepts, accepts part, or declines. */
export default async function VendorRequestsPage() {
  const t = await getTranslations('VendorRequests')
  const tv = await getTranslations('VendorProjects')
  const tc = await getTranslations('Common')
  const supabase = await createClient()
  const ctx = await getVendorContext(supabase)
  if (!ctx) return <main className="p-8"><p className="text-sm text-gray-500">{tv('noAccess')}</p></main>

  const { data } = await supabase
    .from('project_item_sources')
    .select('project_id, catalog_item_id, requested_quantity, quantity, status, out_date, back_date, projects(event_date, couple_names, venues(name)), catalog_items(name)')
    .eq('rental_company_id', ctx.companyId)
  const { data: stockRows } = await supabase
    .from('catalog_item_stock').select('catalog_item_id, quantity').eq('owner_type', 'rental_company').eq('owner_id', ctx.companyId)
  const stockById = new Map((stockRows ?? []).map((s) => [s.catalog_item_id, s.quantity as number]))

  const rows: RequestItem[] = await Promise.all(
    (data ?? []).map(async (r) => {
      const p = r.projects as unknown as { event_date: string | null; couple_names: string | null; venues: { name: string } | null } | null
      const { data: booked } = await supabase.rpc('my_committed_that_day', { p_project: r.project_id, p_item: r.catalog_item_id })
      return {
        projectId: r.project_id,
        itemId: r.catalog_item_id,
        itemName: (r.catalog_items as unknown as { name: string } | null)?.name ?? tv('unknownItem'),
        projectTitle: projectTitle(p?.couple_names ?? null, p?.venues?.name ?? tc('unknownVenue')),
        eventDate: p?.event_date ?? null,
        outDate: (r.out_date as string | null) ?? null,
        backDate: (r.back_date as string | null) ?? null,
        requested: r.requested_quantity,
        granted: r.quantity,
        status: r.status as RequestItem['status'],
        stock: stockById.get(r.catalog_item_id) ?? 0,
        bookedElsewhere: (booked as number | null) ?? 0,
      }
    }),
  )
  const byDate = (a: { eventDate: string | null }, b: { eventDate: string | null }) => (a.eventDate ?? '9999').localeCompare(b.eventDate ?? '9999')
  const pending = rows.filter((r) => r.status === 'pending').sort(byDate)
  const answered = rows.filter((r) => r.status !== 'pending').sort(byDate)

  const waitingCount = pending.length

  const list = 'divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm'
  const label = 'mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide text-gray-400'
  return (
    <VendorShell ctx={ctx}>
      <main className="px-4 sm:px-6 py-10">
        <div className="mx-auto max-w-3xl space-y-6">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900">{t('title')}</h1>
            <p className="mt-1 text-sm text-gray-500">{t('subtitle')}</p>
            <details className="mt-2 text-xs text-gray-500">
              <summary className="cursor-pointer select-none hover:text-gray-800">ⓘ {t('howItWorks')}</summary>
              <p className="mt-1.5 max-w-xl leading-relaxed">{t('intro')}</p>
            </details>
          </div>
          <section>
            <h2 className={label}>
              {t('waitingTitle')}
              <span className={`rounded-full px-2 py-0.5 text-[11px] normal-case tracking-normal ${waitingCount > 0 ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-500'}`}>{waitingCount}</span>
            </h2>
            {waitingCount === 0 ? (
              <p className="rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-8 text-center text-sm text-gray-500">{t('nothingWaiting')}</p>
            ) : (
              <ul className={list}>
                {pending.map((r) => <RequestRow key={`${r.projectId}:${r.itemId}`} r={r} />)}
              </ul>
            )}
          </section>
          {answered.length > 0 && (
            <section>
              <h2 className={label}>{t('answered')}</h2>
              <ul className={list}>
                {answered.map((r) => <RequestRow key={`${r.projectId}:${r.itemId}`} r={r} />)}
              </ul>
            </section>
          )}
        </div>
      </main>
    </VendorShell>
  )
}
