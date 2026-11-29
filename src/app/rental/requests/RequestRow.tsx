'use client'

import { useState, useTransition } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import { formatDate } from '@/lib/projectDates'
import { respondToRequest } from './actions'

export type RequestItem = {
  projectId: string
  itemId: string
  itemName: string
  projectTitle: string
  eventDate: string | null
  requested: number
  granted: number
  status: 'pending' | 'accepted' | 'declined'
  stock: number
  /** Promised to other events on the same date. */
  bookedElsewhere: number
}

export default function RequestRow({ r }: { r: RequestItem }) {
  const t = useTranslations('VendorRequests')
  const locale = useLocale() as Locale
  const [qty, setQty] = useState(r.status === 'accepted' ? r.granted : r.requested)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const free = Math.max(0, r.stock - r.bookedElsewhere)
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
      <p className="text-[11px] text-gray-400">{r.eventDate ? t('availability', { stock: r.stock, booked: r.bookedElsewhere, free }) : t('noDate', { stock: r.stock })}</p>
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
