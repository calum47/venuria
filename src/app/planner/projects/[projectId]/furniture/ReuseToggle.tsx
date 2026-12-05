'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { setAreasShared } from './sourceActions'

export type ItemArea = { roomId: string; name: string; count: number; shared: boolean }

/**
 * Per item placed in two areas or more: say which areas use the same pieces (moved from one to the next).
 * Shared areas count once, at their largest; the rest add up as before.
 * Two areas: one tick ("same pieces in both"). Three or more: a tick per area, and sharing needs two of them.
 */
export default function ReuseToggle({
  projectId, itemId, areas, editable,
}: {
  projectId: string; itemId: string; areas: ItemArea[]; editable: boolean
}) {
  const t = useTranslations('Summary')
  const [shared, setShared] = useState<Set<string>>(() => new Set(areas.filter((a) => a.shared).map((a) => a.roomId)))
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const change = (roomIds: string[], on: boolean) => {
    const prev = shared
    const next = new Set(prev)
    for (const id of roomIds) { if (on) next.add(id); else next.delete(id) }
    setShared(next)
    setError(null)
    startTransition(async () => {
      const res = await setAreasShared(projectId, itemId, roomIds, on)
      if ('error' in res) { setShared(prev); setError(res.error ?? null) }
    })
  }

  const counts = areas.map((a) => `${a.name} ${a.count}`).join(' · ')
  const box = 'h-3.5 w-3.5 accent-gray-900'

  if (areas.length === 2) {
    const both = areas.every((a) => shared.has(a.roomId))
    return (
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-400">
        <span className="tabular-nums">{counts}</span>
        <label className={`inline-flex items-center gap-1.5 ${editable ? 'cursor-pointer' : ''} ${both ? 'text-gray-700' : ''}`} title={t('reusedHint')}>
          <input
            type="checkbox" className={box} checked={both} disabled={!editable || pending}
            onChange={(e) => change(areas.map((a) => a.roomId), e.target.checked)}
          />
          {t('reusedBoth')}
        </label>
        {error && <span className="text-red-600">{error}</span>}
      </div>
    )
  }

  const tickedCount = areas.filter((a) => shared.has(a.roomId)).length
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-400">
      <span title={t('reusedHint')}>{t('reusedIn')}</span>
      {areas.map((a) => {
        const on = shared.has(a.roomId)
        return (
          <label
            key={a.roomId}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${on ? 'border-gray-400 text-gray-700' : 'border-gray-200'} ${editable ? 'cursor-pointer' : ''}`}
          >
            <input type="checkbox" className="h-3 w-3 accent-gray-900" checked={on} disabled={!editable || pending} onChange={(e) => change([a.roomId], e.target.checked)} />
            {a.name} <span className="tabular-nums">{a.count}</span>
          </label>
        )
      })}
      {tickedCount === 1 && <span className="text-amber-700">{t('reusedTickAnother')}</span>}
      {error && <span className="text-red-600">{error}</span>}
    </div>
  )
}
