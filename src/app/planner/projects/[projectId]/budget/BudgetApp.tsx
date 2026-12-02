'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import type { Locale } from '@/i18n/config'
import type { DbTeamCategory, DbTeamVendor } from '@/types/db'
import { formatMoney, parseAmount } from '@/lib/payments'
import { NOT_LISTED, NO_CATEGORY, budgetFigures, byCategory, slices, type Slice } from '@/lib/budget'
import {
  createCategory,
  deleteCategory,
  isDuplicateName,
  renameCategory,
  setProjectBudget,
  setVendorCategory,
  sortCategories,
} from '@/lib/supabase/categoryQueries'
import { btn, btnPrimary, errMsg, input } from '../payments/documentUi'

export type BudgetPaymentRow = { id: string; amount: number; paid_at: string | null; vendor_id: string | null; vendor_name: string }

type Props = {
  projectId: string
  teamId: string
  currency: string
  initialTotal: number | null
  payments: BudgetPaymentRow[]
  initialVendors: DbTeamVendor[]
  initialCategories: DbTeamCategory[]
}

export default function BudgetApp({ projectId, teamId, currency, initialTotal, payments, initialVendors, initialCategories }: Props) {
  const t = useTranslations('Budget')
  const tip = useTranslations('Tips')
  const locale = useLocale() as Locale
  const money = (n: number) => formatMoney(n, currency, locale)

  const [total, setTotal] = useState<number | null>(initialTotal)
  const [vendors, setVendors] = useState<DbTeamVendor[]>(initialVendors)
  const [categories, setCategories] = useState<DbTeamCategory[]>(sortCategories(initialCategories))
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const run = async (key: string, fn: () => Promise<void>) => {
    setError(null)
    setBusy(key)
    try {
      await fn()
    } catch (e) {
      setError(isDuplicateName(e) ? t('categoryDuplicate') : errMsg(e, t('somethingWrong')))
    } finally {
      setBusy(null)
    }
  }

  const figures = useMemo(() => budgetFigures(total, payments), [total, payments])
  const rows = useMemo(() => byCategory(payments, vendors), [payments, vendors])
  const pie = useMemo(() => slices(rows, categories), [rows, categories])
  const spent = figures.paid + figures.planned

  const categoryName = (id: string) =>
    id === NO_CATEGORY ? t('noCategory') : id === NOT_LISTED ? t('notListed') : categories.find((c) => c.id === id)?.name ?? t('noCategory')
  const colourOf = (id: string) => pie.find((s) => s.categoryIds.includes(id))?.colour ?? '#d6cfcb'

  // Vendors paid on this project that have no category yet, and typed names not on the vendor list.
  const usedVendorIds = new Set(payments.map((p) => p.vendor_id).filter((x): x is string => !!x))
  const vendorsWithoutCategory = vendors.filter((v) => usedVendorIds.has(v.id) && !v.category_id)
  const unlistedNames = [...new Set(payments.filter((p) => !p.vendor_id || !vendors.some((v) => v.id === p.vendor_id)).map((p) => p.vendor_name.trim()))].sort()

  // ── Total budget editing ──
  const [editingTotal, setEditingTotal] = useState(initialTotal === null)
  const [totalText, setTotalText] = useState(initialTotal === null ? '' : String(initialTotal))
  const saveTotal = (clear = false) =>
    run('total', async () => {
      const value = clear || totalText.trim() === '' ? null : parseAmount(totalText)
      if (!clear && totalText.trim() !== '' && value === null) throw new Error(t('totalInvalid'))
      await setProjectBudget(projectId, value)
      setTotal(value)
      setTotalText(value === null ? '' : String(value))
      setEditingTotal(value === null)
    })

  // Bar: paid, then planned, then what is left, as parts of the larger of the budget and what is committed.
  const scale = Math.max(total ?? 0, spent, 1)
  const pct = (n: number) => `${Math.max(0, (n / scale) * 100)}%`

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {/* ── Total, Paid / Planned / Remaining ── */}
      <section className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.2em] text-gray-500">{t('totalBudget')}</p>
            {editingTotal ? (
              <form
                className="mt-2 flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void saveTotal()
                }}
              >
                <input
                  value={totalText}
                  onChange={(e) => setTotalText(e.target.value)}
                  inputMode="decimal"
                  placeholder={t('totalPlaceholder')}
                  aria-label={t('totalBudget')}
                  className={`${input} w-40 !text-base`}
                />
                <button type="submit" disabled={busy === 'total'} className={btnPrimary}>{t('save')}</button>
                {total !== null && (
                  <button type="button" onClick={() => { setEditingTotal(false); setTotalText(String(total)) }} className={btn + ' !py-1.5 !text-sm'}>{t('cancel')}</button>
                )}
              </form>
            ) : (
              <p className="mt-1 font-serif font-semibold text-5xl text-gray-900 tabular-nums lining-nums">{money(total ?? 0)}</p>
            )}
            {editingTotal && total === null && <p className="mt-1 text-xs text-gray-500">{t('totalHint')}</p>}
          </div>
          {!editingTotal && (
            <div className="flex items-center gap-3 text-xs">
              {total !== null && spent > 0 && <span className="rounded-full bg-brand-50 px-2.5 py-1 font-medium text-brand-800">{t('committedPct', { pct: Math.round((spent / total) * 100) })}</span>}
              <button type="button" onClick={() => setEditingTotal(true)} className="text-gray-600 underline-offset-2 hover:text-gray-900 hover:underline">{t('editTotal')}</button>
              <button type="button" onClick={() => saveTotal(true)} disabled={busy === 'total'} className="text-gray-400 underline-offset-2 hover:text-red-600 hover:underline">{t('clearTotal')}</button>
            </div>
          )}
        </div>

        <div className="flex h-3 w-full overflow-hidden rounded-full bg-gray-100" role="img" aria-label={t('barAria', { paid: money(figures.paid), planned: money(figures.planned) })}>
          {figures.paid > 0 && <div className="h-full bg-brand-600" style={{ width: pct(figures.paid) }} />}
          {figures.planned > 0 && <div className="h-full bg-brand-300" style={{ width: pct(figures.planned) }} />}
        </div>

        <dl className="grid grid-cols-3 gap-3">
          <Figure label={t('paid')} value={money(figures.paid)} swatch="bg-brand-600" />
          <Figure label={t('planned')} value={money(figures.planned)} swatch="bg-brand-300" />
          <Figure label={t('remaining')} value={figures.remaining === null ? '—' : money(figures.remaining)} swatch="bg-gray-200" />
        </dl>
        <p className="border-t border-gray-100 pt-3 text-[11px] text-gray-400">{t('explain')}</p>
      </section>

      {/* ── By category ── */}
      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="flex items-center gap-2 text-2xl text-gray-900">{t('byCategory')}<InfoTip text={tip('budgetCategories')} /></h2>
        {rows.length === 0 ? (
          <p className="text-sm text-gray-500">
            {t('noPayments')}{' '}
            <Link href={`/planner/projects/${projectId}/payments`} className="text-brand-700 hover:underline">{t('goToPayments')}</Link>
          </p>
        ) : (
          <div className="grid items-center gap-8 md:grid-cols-[220px_1fr]">
            <div className="relative">
              <Donut slices={pie} total={spent} label={(s) => sliceName(s)} money={money} ariaLabel={t('donutAria')} />
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-serif font-semibold text-xl tabular-nums lining-nums text-gray-900">{money(spent)}</span>
                <span className="text-[11px] uppercase tracking-wide text-gray-500">{t('committed')}</span>
              </div>
            </div>
            <ul className="space-y-3.5">
              {rows.map((r) => {
                const colour = colourOf(r.id)
                return (
                  <li key={r.id}>
                    <div className="flex items-baseline gap-3 text-sm">
                      <span className="flex min-w-0 flex-1 items-center gap-2 text-gray-900">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colour }} aria-hidden />
                        <span className="truncate">{categoryName(r.id)}</span>
                      </span>
                      <span className="w-10 text-right text-xs tabular-nums text-gray-400">{spent > 0 ? `${Math.round((r.amount / spent) * 100)}%` : '—'}</span>
                      <span className="w-28 text-right font-medium tabular-nums text-gray-900">{money(r.amount)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                        <div className="flex h-full" style={{ width: `${(r.amount / Math.max(1, ...rows.map((x) => x.amount))) * 100}%` }}>
                          <span className="h-full" style={{ width: r.amount > 0 ? `${(r.paid / r.amount) * 100}%` : 0, background: colour }} />
                          <span className="h-full flex-1" style={{ background: `${colour}55` }} />
                        </div>
                      </div>
                      <span className="w-[8.5rem] text-right text-[11px] tabular-nums text-gray-500">{t('paid')} {money(r.paid)}</span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </section>

      {/* ── Things to sort so every payment lands in a category ── */}
      {(vendorsWithoutCategory.length > 0 || unlistedNames.length > 0) && (
        <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-5 sm:p-6">
          <h2 className="flex items-center gap-2 text-2xl text-gray-900">{t('toSort')}<InfoTip text={tip('budgetToSort')} /></h2>
          {vendorsWithoutCategory.length > 0 && (
            <ul className="space-y-2">
              {vendorsWithoutCategory.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="min-w-40 text-gray-900">{v.name}</span>
                  <select
                    value=""
                    disabled={busy === `vendor:${v.id}`}
                    aria-label={t('chooseCategoryFor', { name: v.name })}
                    onChange={(e) => {
                      const id = e.target.value
                      if (!id) return
                      void run(`vendor:${v.id}`, async () => {
                        await setVendorCategory(v.id, id)
                        setVendors((cur) => cur.map((x) => (x.id === v.id ? { ...x, category_id: id } : x)))
                      })
                    }}
                    className={input}
                  >
                    <option value="">{t('chooseCategory')}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          )}
          {unlistedNames.length > 0 && (
            <p className="text-sm text-gray-700">
              {t('unlistedIntro', { names: unlistedNames.map((n) => `«${n}»`).join(', ') })}{' '}
              <Link href={`/planner/projects/${projectId}/payments`} className="text-brand-700 hover:underline">{t('fixOnPayments')}</Link>
            </p>
          )}
        </section>
      )}

      <CategoryManager
        teamId={teamId}
        categories={categories}
        setCategories={setCategories}
        onVendorsUncategorised={(id) => setVendors((cur) => cur.map((v) => (v.category_id === id ? { ...v, category_id: null } : v)))}
        run={run}
        busy={busy}
      />
    </div>
  )

  function sliceName(s: Slice): string {
    if (s.key === 'other') return t('otherCategories')
    if (s.key === 'unsorted') return t('unsorted')
    return categoryName(s.key)
  }
}

function Figure({ label, value, swatch }: { label: string; value: string; swatch: string }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-gray-500">
        <span className={`inline-block h-2 w-2 rounded-full ${swatch}`} aria-hidden />
        {label}
      </dt>
      <dd className="mt-0.5 truncate text-lg font-medium text-gray-900 tabular-nums">{value}</dd>
    </div>
  )
}

/** Donut of paid + planned per category; 2px white gaps between slices, native tooltip on hover. */
function Donut({ slices: list, total, label, money, ariaLabel }: { slices: Slice[]; total: number; label: (s: Slice) => string; money: (n: number) => string; ariaLabel: string }) {
  const r = 70
  const width = 24
  const c = 2 * Math.PI * r
  const gap = list.length > 1 ? 2 : 0
  const lengths = list.map((s) => (total > 0 ? (s.amount / total) * c : 0))
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0))
  return (
    <svg viewBox="0 0 200 200" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label={ariaLabel}>
      <g transform="rotate(-90 100 100)">
        {list.map((s, i) => {
          const len = lengths[i]
          return (
            <circle
              key={s.key}
              cx="100"
              cy="100"
              r={r}
              fill="none"
              stroke={s.colour}
              strokeWidth={width}
              strokeDasharray={`${Math.max(0, len - gap)} ${c - Math.max(0, len - gap)}`}
              strokeDashoffset={-starts[i]}
              className="transition-opacity hover:opacity-80"
            >
              <title>{`${label(s)}: ${money(s.amount)} (${Math.round((s.amount / total) * 100)}%)`}</title>
            </circle>
          )
        })}
      </g>
    </svg>
  )
}

function CategoryManager({
  teamId,
  categories,
  setCategories,
  onVendorsUncategorised,
  run,
  busy,
}: {
  teamId: string
  categories: DbTeamCategory[]
  setCategories: (fn: (cur: DbTeamCategory[]) => DbTeamCategory[]) => void
  onVendorsUncategorised: (categoryId: string) => void
  run: (key: string, fn: () => Promise<void>) => Promise<void>
  busy: string | null
}) {
  const t = useTranslations('Budget')
  const [newName, setNewName] = useState('')
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

  return (
    <details className="group rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
      <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
        <span className="text-2xl text-gray-900 [font-family:var(--font-serif)]">{t('categories')}</span>
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] tabular-nums text-gray-500">{categories.length}</span>
        <span className="flex-1" />
        <span aria-hidden className="text-gray-400 transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <p className="mt-2 text-xs text-gray-500">{t('categoriesHint')}</p>
      <ul className="mt-4 flex flex-wrap gap-2">
        {categories.map((c) => (
          <li key={c.id}>
            {editing?.id === c.id ? (
              <form
                className="flex items-center gap-1.5 rounded-full border border-brand-300 bg-white py-0.5 pl-1 pr-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (!editing.name.trim()) return
                  void run(`cat:${c.id}`, async () => {
                    const saved = await renameCategory(c.id, editing.name)
                    setCategories((cur) => sortCategories(cur.map((x) => (x.id === saved.id ? saved : x))))
                    setEditing(null)
                  })
                }}
              >
                <input value={editing.name} onChange={(e) => setEditing({ id: c.id, name: e.target.value })} onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} maxLength={60} aria-label={t('categoryName')} className="w-40 rounded-full px-2 py-0.5 text-sm text-gray-900 focus:outline-none" autoFocus />
                <button type="submit" disabled={busy === `cat:${c.id}`} className="rounded-full bg-brand-600 px-2.5 py-0.5 text-xs text-white hover:bg-brand-700 disabled:opacity-50">{t('save')}</button>
                <button type="button" onClick={() => setEditing(null)} aria-label={t('cancel')} className="px-1 text-sm text-gray-400 hover:text-gray-700">×</button>
              </form>
            ) : confirmDelete === c.id ? (
              <span className="flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 py-0.5 pl-3 pr-1 text-sm text-red-800" title={t('deleteKeepsVendors')}>
                {c.name}
                <button
                  type="button"
                  disabled={busy === `cat:${c.id}`}
                  onClick={() =>
                    run(`cat:${c.id}`, async () => {
                      await deleteCategory(c.id)
                      setCategories((cur) => cur.filter((x) => x.id !== c.id))
                      onVendorsUncategorised(c.id)
                      setConfirmDelete(null)
                    })
                  }
                  className="rounded-full bg-red-600 px-2.5 py-0.5 text-xs text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {t('confirmDelete')}
                </button>
                <button type="button" onClick={() => setConfirmDelete(null)} className="px-1.5 text-xs text-gray-600 hover:text-gray-900">{t('keep')}</button>
              </span>
            ) : (
              <span className="flex items-center rounded-full border border-gray-200 bg-white text-sm text-gray-800 hover:border-gray-300">
                <button type="button" onClick={() => setEditing({ id: c.id, name: c.name })} title={t('rename')} className="py-1 pl-3 pr-1.5">{c.name}</button>
                <button type="button" onClick={() => setConfirmDelete(c.id)} aria-label={`${t('delete')}: ${c.name}`} title={t('delete')} className="rounded-full py-1 pl-1 pr-2.5 text-gray-300 hover:text-red-600">×</button>
              </span>
            )}
          </li>
        ))}
        <li>
          <form
            className="flex items-center rounded-full border border-dashed border-gray-300 bg-white focus-within:border-brand-400"
            onSubmit={(e) => {
              e.preventDefault()
              if (!newName.trim()) return
              void run('cat:new', async () => {
                const created = await createCategory(teamId, newName, Math.max(0, ...categories.map((c) => c.sort_order)) + 1)
                setCategories((cur) => sortCategories([...cur, created]))
                setNewName('')
              })
            }}
          >
            <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} placeholder={`+ ${t('newCategory')}`} aria-label={t('newCategory')} className="w-36 rounded-full bg-transparent py-1 pl-3 pr-1 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none" />
            {newName.trim() && <button type="submit" disabled={busy === 'cat:new'} className="mr-1 rounded-full bg-brand-600 px-2.5 py-0.5 text-xs text-white hover:bg-brand-700 disabled:opacity-50">{t('addCategory')}</button>}
          </form>
        </li>
      </ul>
      <p className="mt-3 text-[11px] text-gray-400">{t('categoriesTip')}</p>
    </details>
  )
}
