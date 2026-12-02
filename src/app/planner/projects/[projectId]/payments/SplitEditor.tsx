'use client'

import { useId } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { Tr } from '@/i18n/types'
import type { Locale } from '@/i18n/config'
import { DateField } from '@/components/DateField'
import { formatMoney, parseAmount, sumAmounts } from '@/lib/payments'
import { isIsoDate } from '@/lib/projectDates'
import type { PaymentPart } from '@/lib/supabase/paymentQueries'
import { btn, input } from './documentUi'

export type SplitRow = { amount: string; dueDate: string; notes: string }
export const MAX_PARTS = 24

/** Two rows that add up to `total`: half each (the odd cent goes to the first), the first on `dueDate`. */
export function initialSplitRows(total: number, dueDate: string, notes: string | null): SplitRow[] {
  const cents = Math.round(total * 100)
  const first = Math.ceil(cents / 2)
  return [
    { amount: (first / 100).toFixed(2), dueDate, notes: notes ?? '' },
    { amount: ((cents - first) / 100).toFixed(2), dueDate: '', notes: '' },
  ]
}

/** Every row needs an amount above zero and a due date; with `total` set the rows must add up to it exactly. */
export function validateSplit(rows: SplitRow[], total: number | null, t: Tr): { parts: PaymentPart[] } | { error: string } {
  if (rows.length < 2) return { error: t('splitNeedTwo') }
  const parts: PaymentPart[] = []
  for (const r of rows) {
    const amount = parseAmount(r.amount)
    if (amount === null || amount <= 0) return { error: t('splitEnterAmount') }
    if (!isIsoDate(r.dueDate)) return { error: t('splitEnterDate') }
    parts.push({ amount, dueDate: r.dueDate, notes: r.notes.trim() || null })
  }
  if (total !== null && Math.round(sumAmounts(parts.map((p) => p.amount)) * 100) !== Math.round(total * 100)) {
    return { error: t('splitMustAddUp') }
  }
  return { parts }
}

/**
 * Instalment rows (amount + due date). With `total` the rows must add up to it and the footer shows
 * what is still to assign; without it the total is simply the sum.
 */
export function SplitEditor({
  rows,
  onChange,
  total,
  currency,
}: {
  rows: SplitRow[]
  onChange: (rows: SplitRow[]) => void
  total: number | null
  currency: string
}) {
  const t = useTranslations('Pay')
  const locale = useLocale() as Locale
  const uid = useId()
  const money = (n: number) => formatMoney(n, currency, locale)
  const set = (i: number, patch: Partial<SplitRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const sum = sumAmounts(rows.map((r) => parseAmount(r.amount) ?? 0))
  const left = total === null ? 0 : Math.round(total * 100 - sum * 100) / 100

  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="space-y-1">
           <div className="flex items-end gap-2">
            <span className="mb-1.5 w-5 shrink-0 text-center text-xs text-gray-400">{i + 1}</span>
            <div className="min-w-0 flex-1">
              {i === 0 && <label htmlFor={`${uid}-a${i}`} className="mb-0.5 block text-[11px] text-gray-500">{t('fieldAmount')}</label>}
              <input id={`${uid}-a${i}`} aria-label={t('splitAmountN', { n: i + 1 })} value={r.amount} inputMode="decimal" onChange={(e) => set(i, { amount: e.target.value })} className={`${input} w-full`} />
            </div>
            <div className="min-w-0 flex-1">
              {i === 0 && <label htmlFor={`${uid}-d${i}`} className="mb-0.5 block text-[11px] text-gray-500">{t('fieldDueDate')}</label>}
              <DateField id={`${uid}-d${i}`} ariaLabel={t('splitDateN', { n: i + 1 })} value={r.dueDate} onChange={(iso) => set(i, { dueDate: iso })} className={input} />
            </div>
            <button
              type="button"
              disabled={rows.length <= 2}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
              aria-label={t('splitRemoveN', { n: i + 1 })}
              title={t('remove')}
              className="mb-1 shrink-0 rounded px-1.5 text-base leading-none text-gray-300 hover:text-red-600 disabled:invisible"
            >
              ×
            </button>
           </div>
           <input value={r.notes} onChange={(e) => set(i, { notes: e.target.value })} maxLength={500} placeholder={t('splitNotesN', { n: i + 1 })} aria-label={t('splitNotesN', { n: i + 1 })} className={`${input} ml-7 w-[calc(100%-1.75rem)]`} />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" disabled={rows.length >= MAX_PARTS} onClick={() => onChange([...rows, { amount: '', dueDate: '', notes: '' }])} className={btn}>
          + {t('splitAddInstalment')}
        </button>
        <p className={`text-xs tabular-nums ${total !== null && left !== 0 ? 'text-amber-700' : 'text-gray-500'}`}>
          {total === null
            ? t('splitTotal', { amount: money(sum) })
            : left === 0
              ? t('splitAddsUp', { amount: money(total) })
              : t('splitLeft', { assigned: money(sum), total: money(total), left: money(left) })}
        </p>
      </div>
    </div>
  )
}
