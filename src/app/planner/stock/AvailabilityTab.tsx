'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { DbStockItem, StockHeldRow } from '@/types/db'
import type { Locale } from '@/i18n/config'
import { getStockHeldBetween } from '@/lib/supabase/stockQueries'
import { formatDateNoWeekday, todayIso } from '@/lib/projectDates'
import type { FurnitureOption } from './StockApp'
import { Labelled } from '@/components/Labelled'
import { cardCls, fieldCls } from './ui'

type Props = {
  items: DbStockItem[]
  furniture: FurnitureOption[]
  /** Changes whenever reservations change, so the counts reload. */
  version: number
}

type Row = { key: string; name: string; kind: 'stock' | 'furniture'; total: number; held: number; holders: StockHeldRow[] }

/**
 * What is free between two dates: total minus everything held then. Furniture and reusable products count only when
 * the dates overlap; consumables count until their reservation is marked used (stock_held_between, migration 100).
 */
export default function AvailabilityTab({ items, furniture, version }: Props) {
  const t = useTranslations('Stock')
  const locale = useLocale() as Locale
  const [from, setFrom] = useState(todayIso())
  const [to, setTo] = useState(todayIso())
  const [held, setHeld] = useState<StockHeldRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!from || !to || to < from) return
    let cancelled = false
    getStockHeldBetween(from, to)
      .then((rows) => { if (!cancelled) { setHeld(rows); setError(null) } })
      .catch(() => { if (!cancelled) setError(t('couldNotLoadAvailability')) })
    return () => { cancelled = true }
  }, [from, to, version, t])

  const rows = useMemo<Row[]>(() => {
    const byKey = new Map<string, StockHeldRow[]>()
    for (const h of held ?? []) {
      const k = `${h.kind}:${h.item_id}`
      byKey.set(k, [...(byKey.get(k) ?? []), h])
    }
    const out: Row[] = [
      ...items.filter((i) => !i.on_demand).map((i) => ({ key: `stock:${i.id}`, name: i.name, kind: 'stock' as const, total: i.current_stock })),
      ...furniture.map((f) => ({ key: `furniture:${f.id}`, name: f.name, kind: 'furniture' as const, total: f.total })),
    ].map((r) => {
      const holders = byKey.get(r.key) ?? []
      return { ...r, holders, held: holders.reduce((s, h) => s + h.qty, 0) }
    })
    const q = query.trim().toLowerCase()
    return out.filter((r) => !q || r.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name))
  }, [items, furniture, held, query])

  const range = (a: string, b: string) => (a === b ? formatDateNoWeekday(a, locale) : `${formatDateNoWeekday(a, locale)} – ${formatDateNoWeekday(b, locale)}`)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <Labelled label={t('fromDate')}>
          <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value) }} className={fieldCls} />
        </Labelled>
        <Labelled label={t('untilDate')}>
          <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={fieldCls} />
        </Labelled>
        <Labelled label={t('search')} className="min-w-[12rem] flex-1">
          <input value={query} onChange={(e) => setQuery(e.target.value)} className={`${fieldCls} w-full`} />
        </Labelled>
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {rows.length === 0 ? (
        <p className="text-sm text-gray-400">{t('noProductsYet')}</p>
      ) : (
        <div className={`${cardCls} overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-gray-400">
              <tr>
                <th className="px-4 py-2 font-normal">{t('item')}</th>
                <th className="px-4 py-2 text-right font-normal">{t('total')}</th>
                <th className="px-4 py-2 text-right font-normal">{t('reserved')}</th>
                <th className="px-4 py-2 text-right font-normal">{t('free')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => {
                const free = r.total - r.held
                const isOpen = openKey === r.key
                return (
                  <Fragment key={r.key}>
                    <tr
                      onClick={() => r.holders.length > 0 && setOpenKey(isOpen ? null : r.key)}
                      className={r.holders.length > 0 ? 'cursor-pointer hover:bg-gray-50' : ''}
                    >
                      <td className="px-4 py-2 text-gray-900">
                        {r.holders.length > 0 && <span className="mr-1 text-gray-400">{isOpen ? '▾' : '▸'}</span>}
                        {r.name}
                        {r.kind === 'furniture' && <span className="ml-2 text-[11px] text-gray-400">{t('furniture')}</span>}
                      </td>
                      <td className="px-4 py-2 text-right tabular-nums text-gray-600">{r.total}</td>
                      <td className="px-4 py-2 text-right tabular-nums text-gray-600">{r.held || '—'}</td>
                      <td className={`px-4 py-2 text-right font-medium tabular-nums ${free < 0 ? 'text-red-600' : free === 0 ? 'text-amber-700' : 'text-gray-900'}`}>{free}</td>
                    </tr>
                    {isOpen &&
                      r.holders.map((h, i) => (
                        <tr key={`${r.key}-${i}`} className="bg-gray-50/60 text-xs text-gray-600">
                          <td className="py-1.5 pl-9 pr-4">
                            {h.label ?? '—'}
                            {h.source === 'request' && <span className="ml-2 text-gray-400">{t('plannerRequest')}</span>}
                          </td>
                          <td colSpan={2} className="px-4 py-1.5 text-right">{h.start_date && h.end_date ? range(h.start_date, h.end_date) : ''}</td>
                          <td className="px-4 py-1.5 text-right tabular-nums">{h.qty}</td>
                        </tr>
                      ))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
