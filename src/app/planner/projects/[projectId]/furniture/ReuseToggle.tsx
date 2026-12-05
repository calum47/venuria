'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { setAreaShared } from './sourceActions'

export type ItemArea = { roomId: string; name: string; count: number; shared: boolean }

/**
 * Per item placed in two areas or more: tick the areas that use the same pieces (moved from one to the next).
 * Ticked areas count once, at their largest; the rest add up as before.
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

  const toggle = (roomId: string, next: boolean) => {
    const flip = (s: Set<string>, on: boolean) => { const n = new Set(s); if (on) n.add(roomId); else n.delete(roomId); return n }
    setShared((s) => flip(s, next))
    setError(null)
    startTransition(async () => {
      const res = await setAreaShared(projectId, itemId, roomId, next)
      if ('error' in res) { setShared((s) => flip(s, !next)); setError(res.error ?? null) }
    })
  }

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
            <input
              type="checkbox" className="h-3 w-3 accent-gray-900" checked={on}
              disabled={!editable || pending} onChange={(e) => toggle(a.roomId, e.target.checked)}
            />
            {a.name} <span className="tabular-nums">{a.count}</span>
          </label>
        )
      })}
      {error && <span className="text-red-600">{error}</span>}
    </div>
  )
}
