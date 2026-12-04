'use client'

import { useState, useTransition } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import { formatDate } from '@/lib/projectDates'
import { respondToRequest, setRequestDates } from './actions'

export type RequestItem = {
  projectId: string
  itemId: string
  itemName: string
  projectTitle: string
  eventDate: string | null
  /** Delivery and pickup (migration 100). Null = the event date. */
  outDate: string | null
  backDate: string | null
  requested: number
  granted: number
  status: 'pending' | 'accepted' | 'declined'
  stock: number
  /** Held by other events and reservations over this request's dates. */
  bookedElsewhere: number
}

export default function RequestRow({ r }: { r: RequestItem }) {
  const t = useTranslations('VendorRequests')
  const locale = useLocale() as Locale
  const [qty, setQty] = useState(r.status === 'accepted' ? r.granted : r.requested)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const free = Math.max(0, r.stock - r.bookedElsewhere)
  const [editingDates, setEditingDates] = useState(false)
  const [out, setOut] = useState(r.outDate ?? r.eventDate ?? '')
  const [back, setBack] = useState(r.backDate ?? r.eventDate ?? '')
  const saveDates = () => {
    setError(null)
    startTransition(async () => {
      const res = await setRequestDates(r.projectId, r.itemId, out || null, back || null)
      if (res.error) setError(res.error)
      else setEditingDates(false)
    })
  }
  const custom = !!(r.outDate || r.backDate)
  const overFree = qty > free

  const answer = (n: number) => {
    setError(null)
    startTransition(async () => {
      const res = await respondToRequest(r.projectId, r.itemId, n)
      if (res.error) setError(res.error)
    })
  }

  const isPending = r.status === 'pending'
  return (
    <li className={`space-y-3 px-5 py-4 text-sm ${isPending ? 'border-l-4 border-amber-300' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-800">{r.requested}×</span>
            <span className="font-medium text-gray-900">{r.itemName}</span>
          </p>
          <p className="mt-0.5 text-sm text-gray-500">{r.projectTitle}{r.eventDate ? ` · ${formatDate(r.eventDate, locale)}` : ''}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs ${
            r.status === 'accepted' ? 'bg-green-100 text-green-800' : r.status === 'declined' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
          }`}
        >
          {r.status === 'pending' && t('statusPending')}
          {r.status === 'accepted' && (r.granted < r.requested ? t('statusAcceptedPart', { granted: r.granted, asked: r.requested }) : t('statusAccepted'))}
          {r.status === 'declined' && t('statusDeclined')}
        </span>
      </div>
      <p className="text-[11px] text-gray-400">{r.eventDate || custom ? t('availability', { stock: r.stock, booked: r.bookedElsewhere, free }) : t('noDate', { stock: r.stock })}</p>
      {editingDates ? (
        <div className="flex flex-wrap items-end gap-2 text-xs">
          <label className="text-gray-500">
            {t('outDate')}
            <input type="date" value={out} onChange={(e) => { setOut(e.target.value); if (back && back < e.target.value) setBack(e.target.value) }} className="mt-0.5 block rounded-lg border border-gray-200 px-2 py-1 text-sm" />
          </label>
          <label className="text-gray-500">
            {t('backDate')}
            <input type="date" value={back} min={out || undefined} onChange={(e) => setBack(e.target.value)} className="mt-0.5 block rounded-lg border border-gray-200 px-2 py-1 text-sm" />
          </label>
          <button type="button" disabled={pending} onClick={saveDates} className="rounded-full bg-brand-600 px-3 py-1 text-white hover:bg-brand-700 disabled:opacity-40">{t('saveDates')}</button>
          <button type="button" onClick={() => setEditingDates(false)} className="px-1 text-gray-500 hover:text-gray-900">{t('cancelDates')}</button>
        </div>
      ) : (
        <button type="button" onClick={() => setEditingDates(true)} className="text-xs text-gray-500 hover:text-brand-700 hover:underline">
          {custom && r.outDate && r.backDate
            ? t('outAndBack', { out: formatDate(r.outDate, locale), back: formatDate(r.backDate, locale) })
            : t('setOutAndBack')}
        </button>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="number" min={1} max={r.requested} value={qty}
          onChange={(e) => setQty(Math.min(r.requested, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
          aria-label={t('quantityToAccept')} disabled={pending}
          className="w-20 rounded-xl border border-gray-300 px-3 py-1.5 text-right text-sm focus:border-brand-400 focus:outline-none"
        />
        <button
          type="button" disabled={pending || qty < 1}
          onClick={() => answer(qty)}
          className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40"
        >
          {qty >= r.requested ? t('accept') : t('acceptPart', { count: qty, asked: r.requested })}
        </button>
        <button
          type="button" disabled={pending}
          onClick={() => answer(0)}
          className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40"
        >
          {t('decline')}
        </button>
        {overFree && <span className="text-xs text-amber-700">{t('overFree', { free })}</span>}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </li>
  )
}
