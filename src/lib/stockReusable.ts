import type { DbStockItem, DbStockSale } from '@/types/db'

/** A sale of a reusable item whose return has not been confirmed yet. Sales made before the item was flagged reusable are ignored. */
export function isAwaitingReturn(sale: DbStockSale, item: DbStockItem | undefined): boolean {
  if (!item?.reusable || sale.return_confirmed_at) return false
  return !item.reusable_since || new Date(sale.sold_at) >= new Date(item.reusable_since)
}

/** Revenue minus cost. For a reusable sale only items that did NOT come back cost anything; until the return is confirmed cost counts as 0. */
export function saleProfit(sale: DbStockSale, item: DbStockItem | undefined): number {
  const revenue = sale.unit_price * sale.qty
  const reusableSale = !!sale.return_confirmed_at || isAwaitingReturn(sale, item)
  if (!reusableSale) return revenue - sale.unit_cost_snapshot * sale.qty
  if (!sale.return_confirmed_at) return revenue
  return revenue - sale.unit_cost_snapshot * (sale.qty - sale.returned_qty)
}
