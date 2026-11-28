'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { respondToLine } from './actions'

export type RequestLine = {
  id: string
  projectId: string
  description: string
  quantity: number | null
  projectTitle: string
  eventDate: string | null
  status: 'pending' | 'accepted' | 'declined'
  replyNote: string | null
}

/** A planner's free-text request: accept or decline, with an optional note back (migration 060). */
export default function LineRow({ r }: { r: RequestLine }) {
  const t = useTranslations('VendorRequests')
  const [note, setNote] = useState(r.replyNote ?? '')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const answer = (accept: boolean) => {
    setError(null)
    startTransition(async () => {
      const res = await respondToLine(r.projectId, r.id, accept, note)
      if (res.error) setError(res.error)
    })
  }

  return (
    <li className="space-y-2 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-gray-900">
          <span className="font-medium">{r.quantity !== null ? `${r.quantity} × ` : ''}{r.description}</span>
          <span className="ml-2 text-gray-500">{r.projectTitle}{r.eventDate ? ` · ${r.eventDate}` : ''}</span>
        </span>
        <span className="flex items-center gap-2">
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{t('customTag')}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              r.status === 'accepted' ? 'bg-green-100 text-green-800' : r.status === 'declined' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
            }`}
          >
            {r.status === 'pending' && t('statusPending')}
            {r.status === 'accepted' && t('statusAccepted')}
            {r.status === 'declined' && t('statusDeclined')}
          </span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} disabled={pending}
          aria-label={t('noteLabel')} placeholder={t('notePlaceholder')}
          className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1 text-sm"
        />
        <button
          type="button" disabled={pending} onClick={() => answer(true)}
          className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs text-white hover:bg-brand-700 disabled:opacity-40"
        >
          {t('accept')}
        </button>
        <button
          type="button" disabled={pending} onClick={() => answer(false)}
          className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-40"
        >
          {t('decline')}
        </button>
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </li>
  )
}
