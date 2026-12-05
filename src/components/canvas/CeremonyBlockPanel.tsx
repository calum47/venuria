'use client'

import { useTranslations } from 'next-intl'
import { useLayoutStore } from '@/stores/layoutStore'
import { useGuestStore } from '@/stores/guestStore'
import type { CeremonyBlockConfig, LayoutObject } from '@/types'
import type { DbCatalogItem } from '@/types/db'
import { buildBlockChairs, MAX_ROWS, MAX_SEATS_PER_SIDE, poseOf, touchingRows } from '@/lib/ceremonyBlock'

type Props = {
  /** Every chair of the block. */
  chairs: LayoutObject[]
  catalogItems: DbCatalogItem[]
}

const pct = (v: number) => Math.round(v * 100)

/** Side panel for a ceremony block: rows with seats left and right of the aisle, each row's curve, aisle and spacing. */
export default function CeremonyBlockPanel({ chairs, catalogItems }: Props) {
  const t = useTranslations('CeremonyBlock')
  const replaceBlock = useLayoutStore((s) => s.replaceBlock)
  const deleteSelection = useLayoutStore((s) => s.deleteSelection)

  const first = chairs[0]
  const seat = first?.ceremony
  const item = catalogItems.find((i) => i.id === first?.catalogItemId)
  if (!first || !seat || !item) return null
  const cfg = seat.block
  const w = item.width_cm
  const d = item.depth_cm
  const touching = touchingRows(cfg, w, d)

  /** Rebuilds the block from new settings, keeping the chairs that still have a seat. `rowMap` renumbers rows (removal). */
  const apply = (next: CeremonyBlockConfig, opts: { turnDeg?: number; rowMap?: (row: number) => number | null } = {}) => {
    const pose = poseOf(first, w, d)
    if (!pose) return
    pose.rotationDeg += opts.turnDeg ?? 0
    const existing = opts.rowMap
      ? chairs.flatMap((c) => {
          const row = opts.rowMap!(c.ceremony!.row)
          return row === null ? [] : [{ ...c, ceremony: { ...c.ceremony!, row } }]
        })
      : chairs
    const built = buildBlockChairs({ blockId: seat.blockId, cfg: next, pose, chairItemId: item.id, chairWidthCm: w, chairDepthCm: d, existing })
    if (built.length === 0) return
    const kept = new Set(built.map((c) => c.id))
    // Guests seated on a chair that went away are freed (as when a chair is deleted).
    chairs.forEach((c) => { if (!kept.has(c.id)) useGuestStore.getState().unassignChair(c.id) })
    replaceBlock(seat.blockId, built)
  }

  const setRow = (r: number, changes: Partial<CeremonyBlockConfig['rows'][number]>) =>
    apply({ ...cfg, rows: cfg.rows.map((row, i) => (i === r ? { ...row, ...changes } : row)) })

  const addRow = () => {
    if (cfg.rows.length >= MAX_ROWS) return
    const last = cfg.rows[cfg.rows.length - 1]
    apply({ ...cfg, rows: [...cfg.rows, { left: last.left, right: last.right, curve: last.curve }] })
  }

  const removeRow = (r: number) => {
    if (cfg.rows.length <= 1) return
    apply({ ...cfg, rows: cfg.rows.filter((_, i) => i !== r) }, { rowMap: (row) => (row === r ? null : row > r ? row - 1 : row) })
  }

  const total = cfg.rows.reduce((n, r) => n + r.left + r.right, 0)
  const turn = Math.round(((((poseOf(first, w, d)?.rotationDeg ?? 0) % 360) + 360) % 360))

  const stepper = (r: number, side: 'left' | 'right') => {
    const value = cfg.rows[r][side]
    const other = side === 'left' ? cfg.rows[r].right : cfg.rows[r].left
    // A block always keeps at least one chair.
    const canLess = value > 0 && total > 1 && (value + other > 1 || cfg.rows.length > 1)
    return (
      <div className="flex items-center gap-1" aria-label={t(side === 'left' ? 'leftSide' : 'rightSide')}>
        <button type="button" onClick={() => setRow(r, { [side]: value - 1 })} disabled={!canLess} className="h-6 w-6 rounded-md bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-30">−</button>
        <span className="w-5 text-center text-sm tabular-nums text-gray-900">{value}</span>
        <button type="button" onClick={() => setRow(r, { [side]: value + 1 })} disabled={value >= MAX_SEATS_PER_SIDE} className="h-6 w-6 rounded-md bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-30">+</button>
      </div>
    )
  }

  const numberInput = (label: string, value: number, onChange: (v: number) => void, max: number) => (
    <label className="flex items-center justify-between gap-3 text-sm text-gray-700">
      {label}
      <input
        type="number"
        min={0}
        max={max}
        step={5}
        value={value}
        onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) onChange(Math.max(0, Math.min(max, Math.round(v)))) }}
        className="w-20 rounded-lg border border-gray-200 px-2 py-1 text-right text-sm"
      />
    </label>
  )

  return (
    <div className="w-80 3xl:w-96 h-full bg-white border-l border-gray-200 flex flex-col">
      <div className="px-4 py-3 border-b border-gray-200">
        <p className="text-[11px] uppercase tracking-wide text-gray-400">{t('selected')}</p>
        <h2 className="font-semibold text-gray-900">{t('title')}</h2>
        <p className="text-xs text-gray-400">{t('summary', { seats: total, rows: cfg.rows.length })}</p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        <div className="space-y-2">
          <label className="block text-sm text-gray-700">
            <span className="flex justify-between"><span>{t('curve')}</span><span className="text-xs text-gray-400">{pct(cfg.curve)}%</span></span>
            <input type="range" min={0} max={100} value={pct(cfg.curve)} onChange={(e) => apply({ ...cfg, curve: Number(e.target.value) / 100 })} className="w-full" />
          </label>
          {numberInput(t('aisle'), cfg.aisleCm, (v) => apply({ ...cfg, aisleCm: v }), 600)}
          {numberInput(t('rowGap'), cfg.rowGapCm, (v) => apply({ ...cfg, rowGapCm: v }), 300)}
          <div className="flex items-center justify-between text-sm text-gray-700">
            {t('turn')}
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => apply(cfg, { turnDeg: -15 })} className="h-6 rounded-md bg-gray-100 px-2 text-xs text-gray-600 hover:bg-gray-200">−15°</button>
              <span className="w-10 text-center text-sm tabular-nums">{turn}°</span>
              <button type="button" onClick={() => apply(cfg, { turnDeg: 15 })} className="h-6 rounded-md bg-gray-100 px-2 text-xs text-gray-600 hover:bg-gray-200">+15°</button>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between text-[11px] uppercase tracking-wide text-gray-400">
            <span>{t('rows')}</span>
            <span className="flex gap-6 pr-8 normal-case tracking-normal"><span>{t('left')}</span><span>{t('right')}</span></span>
          </div>
          {cfg.rows.map((row, r) => {
            const follows = r === 0 || row.curve === undefined
            return (
              <div key={r} className={`rounded-lg border px-2 py-1.5 ${touching.includes(r) ? 'border-red-300 bg-red-50' : 'border-gray-100'}`}>
                <div className="flex items-center gap-2">
                  <span className="w-5 text-xs tabular-nums text-gray-400">{r + 1}</span>
                  <div className="ml-auto flex items-center gap-3">
                    {stepper(r, 'left')}
                    {stepper(r, 'right')}
                  </div>
                  <button type="button" onClick={() => removeRow(r)} disabled={cfg.rows.length <= 1} title={t('removeRow')} aria-label={t('removeRow')} className="h-6 w-6 rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-30">✕</button>
                </div>
                {r > 0 && (
                  <div className="mt-1 flex items-center gap-2 pl-7">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={pct(row.curve ?? cfg.curve)}
                      onChange={(e) => setRow(r, { curve: Number(e.target.value) / 100 })}
                      aria-label={t('rowCurve', { n: r + 1 })}
                      className={`flex-1 ${follows ? 'opacity-40' : ''}`}
                    />
                    {follows
                      ? <span className="w-24 text-right text-[11px] text-gray-400">{t('followsFirst')}</span>
                      : <button type="button" onClick={() => setRow(r, { curve: undefined })} className="w-24 text-right text-[11px] text-brand-600 hover:underline">{t('matchFirst')}</button>}
                  </div>
                )}
                {touching.includes(r) && <p className="mt-1 pl-7 text-[11px] text-red-600">{t('touching')}</p>}
              </div>
            )
          })}
          <button type="button" onClick={addRow} disabled={cfg.rows.length >= MAX_ROWS} className="w-full rounded-lg border border-dashed border-gray-300 py-1.5 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-30">
            {t('addRow')}
          </button>
        </div>
      </div>

      <div className="border-t border-gray-200 p-4">
        <button type="button" onClick={() => { chairs.forEach((c) => useGuestStore.getState().unassignChair(c.id)); deleteSelection() }} className="w-full rounded-lg border border-red-200 py-2 text-sm text-red-600 hover:bg-red-50">
          {t('remove')}
        </button>
      </div>
    </div>
  )
}
