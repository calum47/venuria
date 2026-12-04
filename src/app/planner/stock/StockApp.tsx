'use client'

import { useEffect, useMemo, useState } from 'react'
import type { DbStockGroup, DbStockItem, DbStockPurchase, DbStockSale, DbStockOrder } from '@/types/db'
import {
  getStockGroups,
  getStockItems,
  getStockPurchases,
  getStockSales,
  getStockOrders,
  getStockItemTotals,
  getStockReservations,
  type StockItemTotals,
  type ReservationWithLines,
} from '@/lib/supabase/stockQueries'
import CatalogueTab from './CatalogueTab'
import PurchasesTab from './PurchasesTab'
import SalesTab from './SalesTab'
import OrdersTab from './OrdersTab'
import ReservationsTab from './ReservationsTab'
import AvailabilityTab from './AvailabilityTab'
import { useTranslations } from 'next-intl'

export type ProjectOption = { id: string; label: string }
/** Furniture this stock rents out (a vendor's catalogue items with its count), for reservations and availability. */
export type FurnitureOption = { id: string; name: string; total: number }

type Props = {
  teamId: string
  currency: string
  /** Manager or lead. Members get the reduced set of actions (see migration 017). */
  canManage: boolean
  projects: ProjectOption[]
  /** Empty for a stock with no furniture to rent. */
  furniture?: FurnitureOption[]
}

type Tab = 'catalogue' | 'reservations' | 'availability' | 'purchases' | 'sales' | 'orders'

/** Loads everything once and passes it down: the stat tiles and the Purchases/Sales/Orders pickers all need the item list, so tabs don't each re-fetch it. */
export default function StockApp({ teamId, currency, canManage, projects, furniture = [] }: Props) {
  const tx = useTranslations('Stock')
  const [tab, setTab] = useState<Tab>('catalogue')
  const [groups, setGroups] = useState<DbStockGroup[]>([])
  const [items, setItems] = useState<DbStockItem[]>([])
  const [purchases, setPurchases] = useState<DbStockPurchase[]>([])
  const [sales, setSales] = useState<DbStockSale[]>([])
  const [orders, setOrders] = useState<DbStockOrder[]>([])
  const [totals, setTotals] = useState<StockItemTotals[]>([])
  const [reservations, setReservations] = useState<ReservationWithLines[]>([])
  const [reservationsVersion, setReservationsVersion] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Items and the sales totals move together: any sale, return, purchase or edit can change both.
  const reloadItems = async () => {
    const [i, t] = await Promise.all([getStockItems(), getStockItemTotals()])
    setItems(i)
    setTotals(t)
  }
  const reloadGroups = async () => setGroups(await getStockGroups())
  const reloadPurchases = async () => setPurchases(await getStockPurchases())
  const reloadSales = async () => setSales(await getStockSales())
  const reloadOrders = async () => setOrders(await getStockOrders())
  // Marking a reservation used records Sales, so sales and stock counts reload with it.
  const reloadReservations = async () => {
    setReservations(await getStockReservations())
    setReservationsVersion((v) => v + 1)
    reloadSales()
    reloadItems()
  }

  useEffect(() => {
    let cancelled = false
    Promise.all([getStockGroups(), getStockItems(), getStockPurchases(), getStockSales(), getStockOrders(), getStockItemTotals(), getStockReservations().catch(() => [])])
      .then(([g, i, p, s, o, t, r]) => {
        if (cancelled) return
        setGroups(g)
        setItems(i)
        setPurchases(p)
        setSales(s)
        setOrders(o)
        setTotals(t)
        setReservations(r)
      })
      .catch((err) => !cancelled && setError(err.message ?? tx('failedToLoadStock')))
      .finally(() => !cancelled && setIsLoading(false))
    return () => { cancelled = true }
  }, [tx])

  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const outByItem = useMemo(() => new Map(totals.filter((t) => t.units_out > 0).map((t) => [t.item_id, t.units_out])), [totals])
  const soldByItem = useMemo(() => new Map(totals.map((t) => [t.item_id, t.units_sold])), [totals])
  const stats = useMemo(() => {
    const trackable = items.filter((i) => !i.on_demand)
    const lowStock = trackable.filter((i) => i.current_stock <= i.min_stock_alert)
    // Units of a reusable product out with clients are still owned, so they count in what the stock cost.
    const costValue = trackable.reduce((sum, i) => sum + (i.current_stock + (outByItem.get(i.id) ?? 0)) * i.cost_price, 0)
    const profit = totals.reduce((sum, t) => sum + t.profit, 0)
    const outTotal = totals.reduce((sum, t) => sum + t.units_out, 0)
    return { lowStockCount: lowStock.length, costValue, profit, outTotal, hasReusable: items.some((i) => i.reusable) }
  }, [items, totals, outByItem])

  const pendingOrders = orders.filter((o) => o.status === 'pending').length
  const openReservations = reservations.filter((r) => r.status === 'reserved').length

  if (isLoading) return <p className="text-sm text-gray-400">{tx('loadingStock')}</p>
  if (error) return <p className="text-sm text-red-600">{error}</p>

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {canManage && <StatTile label={tx('stockCost')} hint={tx('whatTheStockYouOwn')} value={money(stats.costValue, currency)} />}
        {canManage && <StatTile label={tx('profitToDate')} hint={tx('everythingSoldAllTime')} value={money(stats.profit, currency)} />}
        <StatTile
          label={tx('lowStock')}
          value={String(stats.lowStockCount)}
          tone={stats.lowStockCount > 0 ? 'warn' : undefined}
        />
        {stats.hasReusable && <StatTile label={tx('outWithClients')} hint={tx('reusableUnitsNotYetReturned')} value={String(stats.outTotal)} />}
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-gray-200 [scrollbar-width:none]">
        {(
          [
            ['catalogue', tx('catalogue')],
            ['reservations', `${tx('reservations')}${openReservations > 0 ? ` (${openReservations})` : ''}`],
            ['availability', tx('availability')],
            ['purchases', tx('purchases')],
            ['sales', tx('sales')],
            ['orders', `${tx('orders')}${pendingOrders > 0 ? ` (${pendingOrders})` : ''}`],
          ] as [Tab, string][]
        )
          // Purchases carry unit costs, which Members must not see (migration 036).
          .filter(([t]) => canManage || t !== 'purchases')
          .map(([t, label]) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`shrink-0 whitespace-nowrap px-3 py-2 text-sm border-b-2 -mb-px transition-colors ${
              tab === t ? 'border-brand-600 text-gray-900 font-medium' : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'catalogue' && (
        <CatalogueTab
          teamId={teamId}
          currency={currency}
          items={items}
          groups={groups}
          canManage={canManage}
          outByItem={outByItem}
          soldByItem={soldByItem}
          onItemsChanged={reloadItems}
          onGroupsChanged={reloadGroups}
        />
      )}
      {tab === 'reservations' && (
        <ReservationsTab
          teamId={teamId}
          items={items}
          furniture={furniture}
          reservations={reservations}
          projects={projects}
          canManage={canManage}
          onChanged={reloadReservations}
        />
      )}
      {tab === 'availability' && <AvailabilityTab items={items} furniture={furniture} version={reservationsVersion} />}
      {tab === 'purchases' && (
        <PurchasesTab
          items={items}
          purchases={purchases}
          projects={projects}
          canManage={canManage}
          currency={currency}
          onChanged={() => { reloadPurchases(); reloadItems() }}
        />
      )}
      {tab === 'sales' && (
        <SalesTab
          items={items}
          sales={sales}
          projects={projects}
          canManage={canManage}
          currency={currency}
          onChanged={() => { reloadSales(); reloadItems() }}
        />
      )}
      {tab === 'orders' && (
        <OrdersTab
          teamId={teamId}
          items={items}
          orders={orders}
          projects={projects}
          canManage={canManage}
          itemById={itemById}
          onChanged={reloadOrders}
        />
      )}
    </div>
  )
}

function StatTile({ label, value, tone, hint }: { label: string; value: string; tone?: 'warn'; hint?: string }) {
  return (
    <div title={hint} className={`rounded-2xl border p-3 shadow-sm ${tone === 'warn' ? 'border-amber-200 bg-amber-50' : 'border-gray-200 bg-white'}`}>
      <p className="text-xs text-gray-400">{label}</p>
      <p className={`text-lg font-semibold mt-0.5 ${tone === 'warn' ? 'text-amber-700' : 'text-gray-900'}`}>{value}</p>
    </div>
  )
}

export function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}
