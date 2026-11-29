'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import type { Tr } from '@/i18n/types'
import { formatMoney, monthGrid, monthLabel, paymentStatus, shiftMonth, sumAmounts, weekdayLabels } from '@/lib/payments'
import { formatDate, todayIso } from '@/lib/projectDates'

export type OverviewPayment = {
  id: string
  projectId: string
  projectTitle: string
  vendor: string
  label: string
  amount: number
  due_date: string
  paid_at: string | null
}

type View = 'calendar' | 'list'
type Filter = 'all' | 'pending' | 'paid'


const navBtn = 'flex h-7 w-7 items-center justify-center rounded-full text-sm text-gray-600 hover:bg-gray-100'

function tone(p: OverviewPayment): string {
  const st = paymentStatus(p)
  if (st.kind === 'paid') return 'bg-green-50 text-green-700'
  if (st.kind === 'overdue') return 'bg-red-50 text-red-700'
  return st.days <= 7 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-600'
}

function statusText(p: OverviewPayment, t: Tr, shortDate: (iso: string) => string): string {
  const st = paymentStatus(p)
  if (st.kind === 'paid') return t('paidOn', { date: shortDate(st.paidAt) })
  if (st.kind === 'overdue') return t('overdueDays', { count: st.days })
  if (st.days === 0) return t('dueToday')
  return t('dueInDays', { count: st.days })
}

/**
 * Every payment, paid and pending, across the projects the planner can edit: a month calendar
 * (the default) or a list grouped by month. Read-only: each payment links to its project's Payments page, where
 * it is marked paid or edited. Which payments appear is decided by the database, so a Member
 * only gets projects they created or are assigned to.
 */
export default function PaymentsOverview({ payments, currency }: { payments: OverviewPayment[]; currency: string }) {
  const [view, setView] = useState<View>('calendar')
  const [filter, setFilter] = useState<Filter>('all')
  const today = todayIso()
  const t = useTranslations('Payments')
  const tc = useTranslations('Common')
  const locale = useLocale() as Locale
  const WEEKDAYS = weekdayLabels(locale)
  const money = (n: number) => formatMoney(n, currency, locale)
  const at = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`)
  const shortDay = (iso: string) => new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric' }).format(at(iso))
  const shortDate = (iso: string) =>
    new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(iso.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) }).format(at(iso))
  // Calendar chips are narrow: no trailing .00, the full figure is in the tooltip.
  const chipMoney = (n: number) => new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n)

  const next = payments.filter((p) => !p.paid_at && p.due_date >= today).sort((a, b) => a.due_date.localeCompare(b.due_date))[0]
  const [ym, setYm] = useState((next ? next.due_date : today).slice(0, 7))
  const [selected, setSelected] = useState<string | null>(null)

  const [y, m] = ym.split('-').map(Number)
  const weeks = useMemo(() => monthGrid(y, m - 1), [y, m])
  const byDay = useMemo(() => {
    const map = new Map<string, OverviewPayment[]>()
    for (const p of payments) map.set(p.due_date, [...(map.get(p.due_date) ?? []), p])
    return map
  }, [payments])

  const unpaid = payments.filter((p) => !p.paid_at)
  const inMonth = payments.filter((p) => p.due_date.startsWith(ym))
  const selectedPayments = selected ? byDay.get(selected) ?? [] : []

  const listed = useMemo(
    () =>
      payments
        .filter((p) => (filter === 'all' ? true : filter === 'paid' ? !!p.paid_at : !p.paid_at))
        .sort((a, b) => a.due_date.localeCompare(b.due_date) || a.projectTitle.localeCompare(b.projectTitle)),
    [payments, filter],
  )
  const months = useMemo(() => {
    const groups: { ym: string; items: OverviewPayment[] }[] = []
    for (const p of listed) {
      const key = p.due_date.slice(0, 7)
      const last = groups[groups.length - 1]
      if (last && last.ym === key) last.items.push(p)
      else groups.push({ ym: key, items: [p] })
    }
    return groups
  }, [listed])

  const row = (p: OverviewPayment, showDate = true) => (
    <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
      <span className="w-14 shrink-0 text-xs tabular-nums text-gray-500">{showDate ? shortDay(p.due_date) : ''}</span>
      <span className="min-w-0 flex-1 basis-48">
        <Link href={`/planner/projects/${p.projectId}/payments`} className={`block truncate font-medium hover:underline ${p.paid_at ? 'text-gray-500' : 'text-gray-900'}`}>{p.vendor}</Link>
        <span className="block truncate text-xs text-gray-500">{p.projectTitle} · {p.label}</span>
      </span>
      <span className={`ml-auto tabular-nums ${p.paid_at ? 'text-gray-400' : 'text-gray-900'}`}>{money(p.amount)}</span>
      <span className={`min-w-[7rem] whitespace-nowrap rounded-full px-2.5 py-0.5 text-center text-xs font-medium ${tone(p)}`}>{statusText(p, t, shortDate)}</span>
    </li>
  )

  const summary =
    view === 'calendar'
      ? inMonth.length === 0
        ? t('nothingDueMonth')
        : t('dueSummary', { count: inMonth.length, amount: money(sumAmounts(inMonth.map((p) => p.amount))) })
      : unpaid.length === 0
        ? ''
        : t('dueSummary', { count: unpaid.length, amount: money(sumAmounts(unpaid.map((p) => p.amount))) })

  const go = (target: string) => { setYm(target); setSelected(null) }

  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-100 px-4 py-2">
        <div className="flex gap-1">
          {(['calendar', 'list'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded-full border px-3 py-1 text-xs ${view === v ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              {v === 'calendar' ? t('viewCalendar') : t('viewList')}
            </button>
          ))}
        </div>
        {view === 'list' ? (
          <div className="flex gap-1">
            {(['all', 'pending', 'paid'] as const).map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={`rounded-full px-2.5 py-1 text-xs ${filter === f ? 'bg-gray-100 font-medium text-gray-900' : 'text-gray-500 hover:text-gray-800'}`}
              >
                {f === 'all' ? t('filterAll') : f === 'pending' ? t('filterPending') : t('filterPaid')}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => go(shiftMonth(ym, -1))} className={navBtn} aria-label={tc('previousMonth')}>←</button>
            <p className="min-w-28 text-center text-sm font-medium text-gray-900">{monthLabel(ym, locale)}</p>
            <button type="button" onClick={() => go(shiftMonth(ym, 1))} className={navBtn} aria-label={tc('nextMonth')}>→</button>
            <button type="button" onClick={() => go(today.slice(0, 7))} className="ml-1 rounded-full px-2.5 py-1 text-xs text-gray-500 hover:text-gray-800">{tc('today')}</button>
          </div>
        )}
        {summary && <p className="ml-auto text-xs text-gray-500">{summary}</p>}
      </div>

      {payments.length === 0 ? (
        <p className="px-4 py-6 text-sm text-gray-400">{t('noPaymentsYet')}</p>
      ) : view === 'list' ? (
        months.length === 0 ? (
          <p className="px-4 py-6 text-sm text-gray-400">{t('nothingInFilter')}</p>
        ) : (
          <div>
            {months.map((g) => (
              <section key={g.ym}>
                <h3 className="border-b border-gray-100 bg-gray-50/70 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">{monthLabel(g.ym, locale)}</h3>
                <ul className="divide-y divide-gray-100">{g.items.map((p, i) => row(p, i === 0 || g.items[i - 1].due_date !== p.due_date))}</ul>
              </section>
            ))}
          </div>
        )
      ) : (
        <div>
          <div className="grid grid-cols-7 border-b border-gray-100 text-center text-[11px] text-gray-400">
            {WEEKDAYS.map((d) => <div key={d} className="py-2 text-xs">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {weeks.flat().map((cell) => {
              const ps = byDay.get(cell.iso) ?? []
              const isToday = cell.iso === today
              const isSelected = cell.iso === selected
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelected(isSelected ? null : cell.iso)}
                  aria-pressed={isSelected}
                  aria-label={t('dayAria', { date: formatDate(cell.iso, locale), count: ps.length })}
                  className={`min-h-24 border-b border-r border-gray-100 p-1.5 text-left align-top sm:min-h-36 ${cell.inMonth ? 'bg-white' : 'bg-gray-50/70'} ${isSelected ? 'ring-2 ring-inset ring-brand-600' : 'hover:bg-gray-50'}`}
                >
                  <span className={isToday ? 'inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white' : `text-xs ${cell.inMonth ? 'text-gray-700' : 'text-gray-300'}`}>
                    {cell.day}
                  </span>
                  <span className="mt-1 block divide-y divide-gray-300/60 overflow-hidden rounded-md">
                    {ps.slice(0, 3).map((p) => (
                      <span key={p.id} title={`${p.projectTitle} — ${p.vendor}, ${p.label}: ${money(p.amount)}`} className={`block px-1.5 py-1 leading-tight ${tone(p)}`}>
                        <span className="flex items-baseline gap-1 text-[11px]">
                          <span className="shrink-0 font-semibold tabular-nums">{chipMoney(p.amount)}</span>
                          <span className="truncate">{p.vendor}</span>
                        </span>
                        <span className="hidden truncate text-[10px] opacity-75 sm:block">{p.projectTitle} · {p.label}</span>
                      </span>
                    ))}
                  </span>
                  {ps.length > 3 && <span className="mt-0.5 block px-1 text-[10px] text-gray-500">{t('moreCount', { count: ps.length - 3 })}</span>}
                </button>
              )
            })}
          </div>
          <p className="px-4 py-1.5 text-[11px] text-gray-400">
            {t.rich('legend', {
              g: (c) => <span className="text-green-700">{c}</span>,
              r: (c) => <span className="text-red-700">{c}</span>,
              a: (c) => <span className="text-amber-700">{c}</span>,
            })}
          </p>
          {selected && (
            <div className="border-t border-gray-100">
              <p className="bg-gray-50 px-4 py-2 text-xs font-medium text-gray-600">
                {formatDate(selected, locale)}{selectedPayments.length === 0 ? ` — ${t('noPaymentsDue')}` : ''}
              </p>
              {selectedPayments.length > 0 && <ul className="divide-y divide-gray-100">{selectedPayments.map((p) => row(p, false))}</ul>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
