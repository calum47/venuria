import { sumAmounts } from './payments'

// Budget page (decided 1 Dec 2026): plain sums over the project's payments, no AI.
// Paid = payments marked paid; Planned = payments not paid yet; Remaining = total budget − both.
// Remaining is a reference only: it may go negative and nothing warns or blocks.

export type BudgetPayment = { amount: number; paid_at: string | null; vendor_id: string | null }
export type BudgetVendor = { id: string; category_id: string | null }
export type BudgetCategory = { id: string; name: string; sort_order: number }

export type BudgetFigures = {
  paid: number
  planned: number
  /** null when no total budget is set. */
  remaining: number | null
}

export function budgetFigures(total: number | null, payments: BudgetPayment[]): BudgetFigures {
  const paid = sumAmounts(payments.filter((p) => p.paid_at).map((p) => p.amount))
  const planned = sumAmounts(payments.filter((p) => !p.paid_at).map((p) => p.amount))
  return { paid, planned, remaining: total === null ? null : sumAmounts([total, -paid, -planned]) }
}

/** `id` is a category id, or one of these two buckets. */
export const NO_CATEGORY = 'none'
export const NOT_LISTED = 'unlisted'

export type CategoryRow = { id: string; amount: number; paid: number }

/**
 * Paid + planned per category, largest first. Payments whose vendor has no category go to
 * NO_CATEGORY; payments whose vendor is not on the team list go to NOT_LISTED.
 */
export function byCategory(payments: BudgetPayment[], vendors: BudgetVendor[]): CategoryRow[] {
  const categoryOf = new Map(vendors.map((v) => [v.id, v.category_id]))
  const sums = new Map<string, { amounts: number[]; paid: number[] }>()
  for (const p of payments) {
    const id = !p.vendor_id || !categoryOf.has(p.vendor_id) ? NOT_LISTED : categoryOf.get(p.vendor_id) ?? NO_CATEGORY
    const s = sums.get(id) ?? { amounts: [], paid: [] }
    s.amounts.push(p.amount)
    if (p.paid_at) s.paid.push(p.amount)
    sums.set(id, s)
  }
  return [...sums.entries()]
    .map(([id, s]) => ({ id, amount: sumAmounts(s.amounts), paid: sumAmounts(s.paid) }))
    .filter((r) => r.amount > 0)
    .sort((a, b) => b.amount - a.amount)
}

/** Validated categorical palette (light surface, 7 slots, fixed order). Text never uses these. */
export const SLICE_COLOURS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2']
export const OTHER_COLOUR = '#9a928d' // gray-400: categories beyond the seventh, folded together
export const UNSORTED_COLOUR = '#d6cfcb' // gray-300: no category / not on the vendor list

export type Slice = { key: string; amount: number; colour: string; categoryIds: string[] }

/**
 * Donut slices: the seven biggest real categories get a colour, assigned in the team's category
 * order (so a colour follows the category, not its rank); the rest fold into one "other" slice;
 * no-category and not-listed fold into one "unsorted" slice.
 */
export function slices(rows: CategoryRow[], categories: BudgetCategory[]): Slice[] {
  const order = new Map(categories.map((c, i) => [c.id, c.sort_order * 1000 + i]))
  const real = rows.filter((r) => r.id !== NO_CATEGORY && r.id !== NOT_LISTED && order.has(r.id))
  const top = real.slice(0, SLICE_COLOURS.length)
  const rest = real.slice(SLICE_COLOURS.length)
  const coloured = [...top]
    .sort((a, b) => order.get(a.id)! - order.get(b.id)!)
    .map((r, i) => ({ key: r.id, amount: r.amount, colour: SLICE_COLOURS[i], categoryIds: [r.id] }))
  const out: Slice[] = [...coloured].sort((a, b) => b.amount - a.amount)
  if (rest.length > 0) out.push({ key: 'other', amount: sumAmounts(rest.map((r) => r.amount)), colour: OTHER_COLOUR, categoryIds: rest.map((r) => r.id) })
  const unsorted = rows.filter((r) => r.id === NO_CATEGORY || r.id === NOT_LISTED || (r.id !== NO_CATEGORY && r.id !== NOT_LISTED && !order.has(r.id)))
  if (unsorted.length > 0) out.push({ key: 'unsorted', amount: sumAmounts(unsorted.map((r) => r.amount)), colour: UNSORTED_COLOUR, categoryIds: unsorted.map((r) => r.id) })
  return out
}
