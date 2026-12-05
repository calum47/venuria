'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { DbCatalogItem } from '@/types/db'

export type CeremonyLayout = {
  chairItemId: string
  rows: number
  perRow: number
  aisle: boolean
  shape: 'straight' | 'semicircle'
}

type Props = {
  chairItems: DbCatalogItem[]
  /** False when the block did not fit anywhere in the area (the modal stays open). */
  onPlace: (layout: CeremonyLayout) => boolean
  onClose: () => void
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(n) ? Math.round(n) : min))

/** Rows of ceremony chairs, straight or in a semicircle facing the front, with an optional centre aisle. */
export default function CeremonyChairsModal({ chairItems, onPlace, onClose }: Props) {
  const t = useTranslations('CeremonyChairs')
  const [layout, setLayout] = useState<CeremonyLayout>({
    chairItemId: chairItems[0]?.id ?? '',
    rows: 6,
    perRow: 10,
    aisle: true,
    shape: 'semicircle',
  })
  const [error, setError] = useState(false)
  const set = (changes: Partial<CeremonyLayout>) => { setError(false); setLayout((l) => ({ ...l, ...changes })) }

  const place = () => {
    if (!layout.chairItemId) return
    if (!onPlace(layout)) setError(true)
  }

  const numberField = (key: 'rows' | 'perRow', max: number) => (
    <label className="flex items-center justify-between gap-3 text-sm text-gray-700">
      {t(key)}
      <input
        type="number"
        min={1}
        max={max}
        value={layout[key]}
        onChange={(e) => set({ [key]: clamp(Number(e.target.value), 1, max) })}
        className="w-20 rounded-lg border border-gray-200 px-2 py-1 text-right text-sm"
      />
    </label>
  )

  return (
    <div data-editor-modal className="fixed inset-0 z-50 flex items-center justify-center bg-black/20" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl p-5 w-80 space-y-3" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-semibold text-gray-900">{t('title')}</h3>

        <div className="grid grid-cols-2 gap-1 rounded-lg bg-gray-100 p-0.5">
          {(['straight', 'semicircle'] as const).map((shape) => (
            <button
              key={shape}
              type="button"
              onClick={() => set({ shape })}
              className={`rounded-md py-1 text-xs font-medium transition-colors ${layout.shape === shape ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
            >
              {t(shape)}
            </button>
          ))}
        </div>

        {chairItems.length > 1 && (
          <select
            value={layout.chairItemId}
            onChange={(e) => set({ chairItemId: e.target.value })}
            className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm"
          >
            {chairItems.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}

        {numberField('rows', 40)}
        {numberField('perRow', 40)}

        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={layout.aisle} onChange={(e) => set({ aisle: e.target.checked })} className="rounded border-gray-300" />
          {t('aisle')}
        </label>

        <p className="text-xs text-gray-400">{t('seats', { n: layout.rows * layout.perRow })}</p>
        {error && <p className="text-sm text-red-600">{t('noRoom')}</p>}

        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className="flex-1 py-2 text-sm text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={place}
            disabled={!layout.chairItemId}
            className="flex-1 py-2 text-sm font-medium text-white bg-brand-600 rounded-lg disabled:opacity-30 hover:bg-brand-700 transition-colors"
          >
            {t('place')}
          </button>
        </div>
      </div>
    </div>
  )
}
