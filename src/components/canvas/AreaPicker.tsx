'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { DbRoom } from '@/types/db'
import { AREA_USES, type AreaUse, type AreaUseMap } from '@/lib/areaUses'
import ToolIcon from './ToolbarIcons'

type Props = {
  rooms: DbRoom[]
  initial: AreaUseMap
  /** First visit: no Cancel, and "Skip" saves every use blank so the picker doesn't come back on its own. */
  firstVisit: boolean
  onSave: (map: AreaUseMap) => Promise<void>
  onClose: () => void
}

/**
 * The venue's areas side by side (photo, seated / standing figures, indoor or outdoor); the planner taps a use
 * on the area that hosts it. Each use belongs to at most one area, and each area hosts at most one use.
 */
export default function AreaPicker({ rooms, initial, firstVisit, onSave, onClose }: Props) {
  const t = useTranslations('AreaPicker')
  const [map, setMap] = useState<AreaUseMap>(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // One use per area (Calum, 4 Dec 2026): picking a use here takes any other use off this area.
  const toggle = (roomId: string, use: AreaUse) =>
    setMap((prev) => {
      if (prev[use] === roomId) return { ...prev, [use]: null }
      const next: AreaUseMap = { ...prev, [use]: roomId }
      for (const u of AREA_USES) if (u !== use && next[u] === roomId) next[u] = null
      return next
    })

  const save = async (next: AreaUseMap) => {
    setBusy(true)
    setError(null)
    try {
      await onSave(next)
    } catch (err) {
      console.error('Failed to save area uses:', err)
      setError(t('saveError'))
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="area-picker-title">
      <div className="flex max-h-[calc(100vh-2rem)] w-full max-w-6xl flex-col rounded-2xl bg-white shadow-xl">
        <div className="px-6 pt-6 pb-3">
          <h2 id="area-picker-title" className="font-serif text-2xl text-gray-900">{t('title')}</h2>
          <p className="mt-1 text-sm text-gray-500">{t('intro')}</p>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto px-6 pb-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {rooms.map((room) => {
            const picture = room.photo_url ?? room.floor_plan_image_url
            return (
              <article key={room.id} className="flex flex-col overflow-hidden rounded-xl border border-gray-200">
                <div className="aspect-[4/3] bg-gray-100">
                  {picture ? (
                    // eslint-disable-next-line @next/next/no-img-element -- public storage URL of any size; next/image would need remote config
                    <img src={picture} alt="" className={`h-full w-full ${room.photo_url ? 'object-cover' : 'object-contain p-2'}`} />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-gray-400">{t('noPhoto')}</div>
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-lg text-gray-900">{room.name}</h3>
                    <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                      <ToolIcon name={room.type === 'outdoor' ? 'outdoor' : 'indoor'} />
                      {room.type === 'outdoor' ? t('outdoor') : t('indoor')}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600">
                    {room.capacity_seated !== null ? t('seatedCount', { n: room.capacity_seated }) : t('seatedUnset')}
                    {' · '}
                    {room.capacity_standing !== null ? t('standingCount', { n: room.capacity_standing }) : t('standingUnset')}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-1" role="group" aria-label={t('usesFor', { room: room.name })}>
                    {AREA_USES.map((use) => {
                      const on = map[use] === room.id
                      return (
                        <button
                          key={use}
                          type="button"
                          aria-pressed={on}
                          disabled={busy}
                          onClick={() => toggle(room.id, use)}
                          className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                            on ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:border-brand-300'
                          }`}
                        >
                          {t(use)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </article>
            )
          })}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-100 px-6 py-3">
          {error && <p role="alert" className="mr-auto text-sm text-red-600">{error}</p>}
          {firstVisit ? (
            <button type="button" disabled={busy} onClick={() => save({})} className="rounded-full px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-40">
              {t('skip')}
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={onClose} className="rounded-full px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-40">
              {t('cancel')}
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => save(map)} className="rounded-full bg-brand-600 px-5 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40">
            {busy ? t('saving') : t('save')}
          </button>
        </div>
      </div>
    </div>
  )
}
