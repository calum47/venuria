import type { SupabaseClient } from '@supabase/supabase-js'
import StockApp, { type FurnitureOption } from './StockApp'
import { projectTitle } from '@/lib/projectTitle'

export type StockOwner = {
  /** The stock team: a planner's team, or a vendor-only login's own team (migration 099). */
  teamId: string
  currency: string
  /** Manager or Lead; a vendor-only login always manages its own stock. */
  canManage: boolean
}

/**
 * The team's stock (catalogue, reservations, availability, purchases, sales, orders). Shared by Team stock and the
 * vendor's Stock page, so a login that is both sees one stock. Role rules come from the database and `canManage`.
 * Furniture comes from the rental company that uses this stock, when it has "Furniture to rent?" on.
 */
export default async function StockSection({ supabase, owner }: { supabase: SupabaseClient; owner: StockOwner }) {
  const [{ data: projects }, { data: companies }] = await Promise.all([
    supabase
      .from('projects')
      .select('id, event_date, couple_names, venues(name)')
      .order('event_date', { ascending: false, nullsFirst: false }),
    supabase.from('rental_companies').select('id').eq('team_id', owner.teamId).eq('is_vendor', true).eq('has_vendor_stock', true),
  ])

  let furniture: FurnitureOption[] = []
  const companyIds = (companies ?? []).map((c) => c.id as string)
  if (companyIds.length > 0) {
    // Furniture is the master catalogue; what a company rents out is its count per item (catalog_item_stock).
    const { data: counts } = await supabase
      .from('catalog_item_stock')
      .select('catalog_item_id, quantity, catalog_items(name)')
      .eq('owner_type', 'rental_company')
      .in('owner_id', companyIds)
      .gt('quantity', 0)
    const byItem = new Map<string, FurnitureOption>()
    for (const c of counts ?? []) {
      const id = c.catalog_item_id as string
      const name = (c.catalog_items as unknown as { name: string } | null)?.name ?? '—'
      const prev = byItem.get(id)
      byItem.set(id, { id, name, total: (prev?.total ?? 0) + (c.quantity as number) })
    }
    furniture = [...byItem.values()].sort((a, b) => a.name.localeCompare(b.name))
  }

  return (
    <StockApp
      teamId={owner.teamId}
      currency={owner.currency}
      canManage={owner.canManage}
      furniture={furniture}
      projects={(projects ?? []).map((p) => ({
        id: p.id,
        label: `${projectTitle(p.couple_names, (p.venues as unknown as { name: string } | null)?.name ?? 'Unknown venue')}${p.event_date ? ` — ${p.event_date}` : ''}`,
      }))}
    />
  )
}

/** A planner's stock owner from their context. */
export function plannerStockOwner(ctx: { team: { id: string; currency: string }; planner: { role: string } }): StockOwner {
  return { teamId: ctx.team.id, currency: ctx.team.currency, canManage: ctx.planner.role !== 'member' }
}
