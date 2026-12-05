import SourcingCell, { type SourceOption } from './SourcingCell'
import { createClient } from '@/lib/supabase/server'
import { getAllLayoutObjectsForProject, getAllProjectZones } from '@/lib/supabase/queries'
import { zoneAreaM2 } from '@/lib/zones'
import type { ProjectZone } from '@/types'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import ProjectOrders from '../ProjectOrders'
import type { DbStockOrder } from '@/types/db'
import type { DbCatalogItem } from '@/types/db'
import type { PdfExportData } from '@/lib/pdfExport/types'
import { loadPdfExportData } from '@/lib/pdfExport/loadData'
import ExportPanel from './ExportPanel'
import ReuseToggle from './ReuseToggle'
import { loadSharedAreas, placedByRoom, placedNeed, usedItemIds as listUsedItemIds } from '@/lib/furnitureDemand'
import { getTranslations } from 'next-intl/server'
import { useTranslations } from 'next-intl'
import { STOCK_TRACKED_CATEGORIES, tableSettingDemand } from '@/lib/tableSetting'

type Params = { projectId: string }

export default async function ProjectSummaryPage({ params }: { params: Promise<Params> }) {
  const { projectId } = await params
  const t = await getTranslations('Summary')
  const tpdf = await getTranslations('Pdf')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return (
      <main className="min-h-screen bg-gray-50 p-8">
        <p className="text-sm text-gray-500">{t('notSignedIn')}</p>
      </main>
    )
  }

  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, venue_id, team_id, event_date, status, couple_names, venues(name)')
    .eq('id', projectId)
    .single()

  if (projectError || !project) {
    return (
      <main className="min-h-screen bg-gray-50 p-8">
        <p className="text-sm text-red-600">{t('notFound')}</p>
      </main>
    )
  }

  const venueName = (project.venues as unknown as { name: string } | null)?.name ?? tpdf('unknownVenue')

  const [layoutObjects, { data: venueStockRows }, { data: rentalCompanies }, zones, { data: roomRows }, sharedAreas] = await Promise.all([
    getAllLayoutObjectsForProject(projectId, supabase),
    supabase.from('catalog_item_stock').select('catalog_item_id, quantity').eq('owner_type', 'venue').eq('owner_id', project.venue_id),
    supabase.from('rental_companies').select('id, name').eq('is_vendor', true).eq('has_vendor_stock', true).order('name'),
    getAllProjectZones(projectId, supabase),
    supabase.from('rooms').select('id, name').eq('venue_id', project.venue_id),
    loadSharedAreas(supabase, projectId),
  ])
  const roomNameById = new Map<string, string>((roomRows ?? []).map((r) => [r.id, r.name]))

  // PDF export data (planner team only; null for anyone else). RLS on the tables it reads is the real gate.
  const exportData: PdfExportData | null = await loadPdfExportData(supabase, projectId, tpdf)

  const zoneLegend = <ZoneLegend zones={zones} roomNameById={roomNameById} />

  // How many of each catalog item are placed (areas ticked as sharing the same pieces count once, at their largest),
  // plus the plates, glasses, candles… that the tables' settings call for (those aren't placed objects).
  const byRoom = placedByRoom(layoutObjects)
  const placedCounts = placedNeed(byRoom, sharedAreas)
  const usedItemIds = listUsedItemIds(layoutObjects)

  if (usedItemIds.length === 0) {
    return (
      <SummaryShell projectId={projectId}>
        {exportData && <div id="export" className="scroll-mt-4"><ExportPanel data={exportData} /></div>}
        <p className="text-sm text-gray-400">{t('nothingPlaced')}</p>
        {zoneLegend}
      </SummaryShell>
    )
  }

  const [{ data: catalogItems }, { data: rentalStockRows }, { data: committedRows }, { data: sourceRows }, { data: accessLevel }] = await Promise.all([
    supabase.from('catalog_items').select('*').in('id', usedItemIds),
    supabase
      .from('catalog_item_stock')
      .select('catalog_item_id, owner_id, quantity')
      .eq('owner_type', 'rental_company')
      .in('catalog_item_id', usedItemIds),
    supabase.rpc('rental_committed_elsewhere', { p_project: projectId, p_items: usedItemIds }),
    supabase.from('project_item_sources').select('catalog_item_id, rental_company_id, quantity, requested_quantity, status').eq('project_id', projectId),
    supabase.rpc('planner_project_access', { pid: projectId }),
  ])
  const editable = accessLevel === 'edit'
  const committedKey = (item: string, co: string) => `${item}:${co}`
  const committedMap = new Map<string, number>((committedRows ?? []).map((r: { catalog_item_id: string; rental_company_id: string; committed: number }) => [committedKey(r.catalog_item_id, r.rental_company_id), r.committed]))
  const sourceMap = new Map((sourceRows ?? []).map((r) => [committedKey(r.catalog_item_id, r.rental_company_id), r]))

  const catalogById = new Map<string, DbCatalogItem>((catalogItems ?? []).map((c) => [c.id, c]))

  // Per-seat items multiply by each table's chairs; per-table items count once per table.
  const onTablesCounts = tableSettingDemand(layoutObjects, new Map([...catalogById].map(([id, c]) => [id, c.scope ?? null])))
  const usedCounts = new Map<string, number>()
  for (const id of usedItemIds) usedCounts.set(id, (placedCounts.get(id) ?? 0) + (onTablesCounts.get(id) ?? 0))
  const venueStockById = new Map<string, number>((venueStockRows ?? []).map((r) => [r.catalog_item_id, r.quantity]))
  const rentalCompanyNameById = new Map<string, string>((rentalCompanies ?? []).map((rc) => [rc.id, rc.name]))

  // catalogItemId -> [{ companyName, quantity }]
  const rentalAvailabilityByItem = new Map<string, SourceOption[]>()
  for (const row of rentalStockRows ?? []) {
    if (row.quantity <= 0 || !rentalCompanyNameById.has(row.owner_id)) continue
    const companyName = rentalCompanyNameById.get(row.owner_id) ?? tpdf('unknownRental')
    const list = rentalAvailabilityByItem.get(row.catalog_item_id) ?? []
    list.push({
      companyId: row.owner_id, companyName, stock: row.quantity,
      committed: committedMap.get(committedKey(row.catalog_item_id, row.owner_id)) ?? 0,
      chosen: sourceMap.get(committedKey(row.catalog_item_id, row.owner_id))?.requested_quantity ?? 0,
      granted: sourceMap.get(committedKey(row.catalog_item_id, row.owner_id))?.quantity ?? 0,
      status: (sourceMap.get(committedKey(row.catalog_item_id, row.owner_id))?.status as SourceOption['status']) ?? null,
    })
    rentalAvailabilityByItem.set(row.catalog_item_id, list)
  }

  const rows = usedItemIds
    .map((id) => {
      const item = catalogById.get(id)
      const used = usedCounts.get(id) ?? 0
            // Stock is tracked only for tables, chairs and table-setting categories. Other items (decorations) have no
            // catalog_item_stock rows, so venueStock would read 0 and look like a shortfall; flag them "not tracked" instead.
      const isStockTracked = !!item && STOCK_TRACKED_CATEGORIES.includes(item.category)
      const venueStock = venueStockById.get(id) ?? 0
      const rentedQty = (rentalAvailabilityByItem.get(id) ?? []).reduce((a, o) => a + (o.status === 'pending' ? o.chosen : o.granted), 0)
      const shortfall = isStockTracked ? Math.max(0, used - rentedQty - venueStock) : 0
      return {
        id,
        name: item?.name ?? tpdf('unknownItem'),
        category: item?.category ?? 'other',
        used,
        onTables: onTablesCounts.get(id) ?? 0,
        // Placed in two areas or more: the planner can tick the areas that use the same pieces.
        areas: [...(byRoom.get(id) ?? new Map<string, number>())]
          .map(([roomId, count]) => ({ roomId, name: roomNameById.get(roomId) ?? t('room'), count, shared: !!sharedAreas.get(id)?.has(roomId) }))
          .sort((a, b) => a.name.localeCompare(b.name)),
        venueStock,
        isStockTracked,
        shortfall,
        rentalAvailability: rentalAvailabilityByItem.get(id) ?? [],
      }
    })
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))

  const totalShortfallItems = rows.filter((r) => r.shortfall > 0).length

  return (
    <SummaryShell projectId={projectId}>
      {exportData && <div id="export" className="scroll-mt-4"><ExportPanel data={exportData} /></div>}
      {totalShortfallItems > 0 && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          {t('exceed', { count: totalShortfallItems, venue: venueName })}
        </div>
      )}

      <table className="w-full text-sm bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        <thead className="bg-gray-50/70 text-gray-400 text-[11px] uppercase tracking-wide">
          <tr>
            <th className="text-left px-4 py-2 font-medium">{t('colItem')}</th>
            <th className="text-right px-4 py-2 font-medium">{t('colPlaced')}</th>
            <th className="text-right px-4 py-2 font-medium">{t('colVenueHas')}</th>
            <th className="text-left px-4 py-2 font-medium">{t('colNeedRent')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((row) => (
            <tr key={row.id} className={row.shortfall > 0 ? 'bg-amber-50/60' : undefined}>
              <td className="px-4 py-2 text-gray-900">
                {row.name}
                {row.onTables > 0 && (
                  <span className="ml-2 text-xs text-gray-400">
                    {row.onTables === row.used ? t('onTables') : t('nOnTables', { count: row.onTables })}
                  </span>
                )}
                {row.areas.length > 1 && (
                  <ReuseToggle projectId={projectId} itemId={row.id} areas={row.areas} editable={editable} />
                )}
              </td>
              <td className="px-4 py-2 text-right tabular-nums text-gray-700">{row.used}</td>
              <td className="px-4 py-2 text-right tabular-nums text-gray-700">
                {row.isStockTracked ? row.venueStock : <span className="text-gray-300">{t('notTracked')}</span>}
              </td>
              <td className="px-4 py-2">
                {row.isStockTracked ? (
                  <SourcingCell
                    projectId={projectId} itemId={row.id} used={row.used} venueStock={row.venueStock}
                    options={row.rentalAvailability} editable={editable} hasEventDate={!!project.event_date}
                  />
                ) : (
                  <span className="text-gray-300">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {zoneLegend}
    </SummaryShell>
  )
}

/** Phase 4b: zone legend per room. Renders nothing when the project has no zones. */
function ZoneLegend({ zones, roomNameById }: { zones: ProjectZone[]; roomNameById: Map<string, string> }) {
  const t = useTranslations('Summary')
  if (zones.length === 0) return null
  const byRoom = new Map<string, ProjectZone[]>()
  for (const z of zones) byRoom.set(z.roomId, [...(byRoom.get(z.roomId) ?? []), z])
  return (
    <section className="mt-6">
      <h2 className="text-lg font-medium text-gray-900 mb-2">{t('zones')}</h2>
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm divide-y divide-gray-100">
        {[...byRoom.entries()].map(([roomId, roomZones]) => (
          <div key={roomId} className="px-4 py-3">
            <p className="text-xs text-gray-400 uppercase tracking-wide mb-1.5">{roomNameById.get(roomId) ?? t('room')}</p>
            <ul className="space-y-1">
              {roomZones.map((z) => (
                <li key={z.id} className="flex items-center gap-2 text-sm">
                  <span className="w-3 h-3 rounded-sm border border-black/10" style={{ backgroundColor: z.color }} />
                  <span className="text-gray-900">{z.name}</span>
                  <span className="text-gray-400 text-xs ml-auto">{zoneAreaM2(z).toFixed(1)} m²</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

function SummaryShell({
  projectId,
  children,
}: {
  projectId: string
  children: React.ReactNode
}) {
  const t = useTranslations('Summary')
  const tn = useTranslations('ProjectNav')
  return (
    <main className="px-4 sm:px-6 py-6">
      <div className="max-w-6xl 3xl:max-w-[100rem] mx-auto">
        {/* Floor plan and Furniture are both in the project sidebar, so no tabs here. */}
        <h1 className="mb-2 text-3xl font-semibold tracking-tight text-gray-900">{tn('furniture')}</h1>
        <p className="mb-5 max-w-3xl text-sm text-gray-500">{t('intro')}</p>
        {children}
        <OrdersSection projectId={projectId} />
      </div>
    </main>
  )
}

/** Team stock orders for this wedding (was on the project hub): what the team ordered sits next to what the plan needs. */
async function OrdersSection({ projectId }: { projectId: string }) {
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) return null
  const { data: access } = await supabase.rpc('planner_project_access', { pid: projectId })
  if (access !== 'edit') return null
  const [{ data: orderRows }, { data: itemRows }] = await Promise.all([
    supabase.from('stock_orders').select('*').eq('project_id', projectId).order('ordered_at', { ascending: false }).limit(200),
    supabase.rpc('stock_items_for_me').select('id, name').order('name'),
  ])
  return (
    <div className="mt-6">
      <ProjectOrders
        projectId={projectId}
        teamId={ctx.team.id}
        items={(itemRows ?? []) as { id: string; name: string }[]}
        initialOrders={(orderRows ?? []) as DbStockOrder[]}
      />
    </div>
  )
}
