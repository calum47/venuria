'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { INTL_TAG, type Locale } from '@/i18n/config'
import type { DbProjectDay, DbTeamCategory, DbTeamVendor, DbTimetableBlock, DbTimetableShift } from '@/types/db'
import { applyShifts } from '@/lib/dayOf'
import { addDays, todayIso } from '@/lib/projectDates'
import {
  createBlock,
  createDay,
  createVendor,
  deleteBlock,
  deleteDay,
  deleteVendor,
  updateBlock,
  updateDay,
  updateVendor,
  type VendorInput,
  saveLaneOrder,
} from '@/lib/supabase/timetableQueries'
import {
  DRAG_SNAP_MIN,
  MAX_END_MIN,
  durationLabel,
  formatMin,
  formatRange,
  isTransportVendor,
  laneLayout,
  parseTime,
  resizeEnd,
  resolveTimes,
  shiftBlock,
  snap,
  visibleRange,
} from '@/lib/timetable'

type Props = {
  projectId: string
  teamId: string
  eventDate: string | null
  initialDays: DbProjectDay[]
  initialBlocks: DbTimetableBlock[]
  /** View-only access: no adding, dragging, editing or deleting. */
  readOnly?: boolean
  initialVendors: DbTeamVendor[]
  /** The team's category list (migration 075), for the vendor form. */
  categories?: DbTeamCategory[]
  /** Live changes (migration 071), shown only in read-only views. */
  shifts?: DbTimetableShift[]
  /** Migration 074: vendor column order for this project (team vendor ids, left to right). */
  laneOrder?: string[]
}

/** Zoom levels (px per minute): compact 60 px/h, normal 96 px/h, large 144 px/h. Remembered per browser. */
const ZOOMS = { compact: 1, normal: 1.6, large: 2.4 } as const
type Zoom = keyof typeof ZOOMS
const ZOOM_KEY = 'venuria.timetableZoom'
const MIN_BLOCK_PX = 18

// The zoom lives in localStorage (per browser), read through useSyncExternalStore so the server render
// (always "normal") and the browser agree, and a change in another tab follows.
let zoomFallback: Zoom = 'normal'
const zoomListeners = new Set<() => void>()
function readZoom(): Zoom {
  try {
    const z = window.localStorage.getItem(ZOOM_KEY)
    return z && z in ZOOMS ? (z as Zoom) : zoomFallback
  } catch {
    return zoomFallback
  }
}
function subscribeZoom(cb: () => void) {
  zoomListeners.add(cb)
  window.addEventListener('storage', cb)
  return () => {
    zoomListeners.delete(cb)
    window.removeEventListener('storage', cb)
  }
}
function setZoom(z: Zoom) {
  zoomFallback = z
  try {
    window.localStorage.setItem(ZOOM_KEY, z)
  } catch {
    /* not remembered, still applied for this visit */
  }
  zoomListeners.forEach((cb) => cb())
}
const NO_VENDOR_COLOUR = '#e5e7eb'
/** Narrowest a column (guests, one vendor, no vendor) gets before the timetable scrolls sideways. */
const LANE_MIN_PX = 150
/** A column with overlapping items widens (one sub-column each) up to this many, instead of squeezing them. */
const MAX_LANE_WEIGHT = 3

const input = 'rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900'
const btn = 'rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const btnPrimary = 'rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50'

function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : fallback
}

type Editing = { kind: 'block'; id: string } | { kind: 'new'; start: number; end: number } | null
type Drag = { id: string; mode: 'move' | 'resize'; delta: number }

export default function TimetableApp({ projectId, teamId, eventDate, initialDays, initialBlocks, initialVendors, categories = [], readOnly = false, shifts = [], laneOrder: initialLaneOrder = [] }: Props) {
  const tr = useTranslations('Timetable')
  const locale = useLocale() as Locale
  const [days, setDays] = useState<DbProjectDay[]>(initialDays)
  const [blocks, setBlocks] = useState<DbTimetableBlock[]>(initialBlocks)
  const [vendors, setVendors] = useState<DbTeamVendor[]>(initialVendors)
  const [activeDayId, setActiveDayId] = useState<string | null>(initialDays[0]?.id ?? null)
  const [editing, setEditing] = useState<Editing>(null)
  const [showVendors, setShowVendors] = useState(false)
  const [editDayId, setEditDayId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<{ id: string; mode: 'move' | 'resize'; startY: number; moved: boolean; delta: number } | null>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  const sortedDays = useMemo(() => [...days].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)), [days])
  const day = sortedDays.find((d) => d.id === activeDayId) ?? sortedDays[0] ?? null
  // Read-only views (vendors) show the live changes of the day; the editable plan never does, so edits stay on the plan.
  const dayBlocks = useMemo(() => {
    const own = blocks.filter((b) => b.day_id === day?.id)
    const dayShifts = shifts.filter((x) => x.day_id === day?.id)
    return readOnly && dayShifts.length > 0 ? applyShifts(own, dayShifts) : own
  }, [blocks, day?.id, readOnly, shifts])
  const vendorById = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors])
  // One column per kind: guests' items on the left, then each vendor, then blocks with no vendor.
  // Vendor columns in the planner's chosen order (per project); vendors never placed follow in legend order.
  const [laneOrder, setLaneOrder] = useState<string[]>(initialLaneOrder)
  const vendorOrder = useMemo(() => {
    const known = new Set(vendors.map((v) => v.id))
    const placed = laneOrder.filter((id) => known.has(id))
    return [...placed, ...vendors.map((v) => v.id).filter((id) => !placed.includes(id))]
  }, [laneOrder, vendors])
  const { lanes, placement } = useMemo(() => laneLayout(dayBlocks, vendorOrder), [dayBlocks, vendorOrder])
  const [dragLane, setDragLane] = useState<string | null>(null)
  /** Puts vendor `id` where `target` is (before it when moving left, after it when moving right) and saves the order. */
  const moveLane = (id: string, target: string) => {
    if (id === target || readOnly) return
    const from = vendorOrder.indexOf(id)
    const to = vendorOrder.indexOf(target)
    if (from < 0 || to < 0) return
    const next = vendorOrder.filter((x) => x !== id)
    next.splice(next.indexOf(target) + (from < to ? 1 : 0), 0, id)
    const before = laneOrder
    setLaneOrder(next)
    void saveLaneOrder(projectId, next).catch((e) => {
      setLaneOrder(before)
      setError(errMsg(e, tr('somethingWrong')))
    })
  }
  const vendorLanes = lanes.filter((l) => l.kind === 'vendor')
  // Each column's width follows how many items overlap in it at most (capped), so overlapping items stay readable.
  const laneWeights = useMemo(() => {
    const w = lanes.map(() => 1)
    for (const pl of placement.values()) w[pl.lane] = Math.min(MAX_LANE_WEIGHT, Math.max(w[pl.lane] ?? 1, pl.cols))
    return w
  }, [lanes, placement])
  const laneOffsets = useMemo(() => laneWeights.reduce<number[]>((acc, _w, i) => [...acc, i === 0 ? 0 : acc[i - 1] + laneWeights[i - 1]], []), [laneWeights])
  const totalWeight = Math.max(1, laneWeights.reduce((a, b) => a + b, 0))
  const zoom = useSyncExternalStore(subscribeZoom, readZoom, () => 'normal' as Zoom)
  const ppm = ZOOMS[zoom]
  const range = useMemo(() => visibleRange(dayBlocks), [dayBlocks])
  const heightPx = (range.to - range.from) * ppm
  const editingBlock = editing?.kind === 'block' ? blocks.find((b) => b.id === editing.id) ?? null : null

  useEffect(() => {
    if (!editing) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setEditing(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing])

  const run = async (fn: () => Promise<void>) => {
    setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setError(errMsg(e, tr('somethingWrong')))
    } finally {
      setBusy(false)
    }
  }

  // ── Days ───────────────────────────────────────────────────────────────────
  const addDay = () =>
    run(async () => {
      const first = days.length === 0
      const label = first ? tr('weddingDay') : tr('dayN', { n: days.length + 1 })
      const position = days.reduce((m, d) => Math.max(m, d.position), -1) + 1
      // Every day has a date (the RSVP link shows the day view on it): the wedding date first, then the day after the last.
      const lastDate = days.map((d) => d.day_date).filter((x): x is string => !!x).sort().pop()
      const date = first ? eventDate ?? todayIso() : lastDate ? addDays(lastDate, 1) : eventDate ?? todayIso()
      const d = await createDay(projectId, label, date, position)
      if (!first) setEditDayId(d.id)
      setDays((prev) => [...prev, d])
      setActiveDayId(d.id)
    })

  // ── Drag / resize ──────────────────────────────────────────────────────────
  const previewTimes = (b: DbTimetableBlock) => {
    if (!drag || drag.id !== b.id) return { start: b.start_min, end: b.end_min }
    return drag.mode === 'move'
      ? shiftBlock(b.start_min, b.end_min, drag.delta)
      : resizeEnd(b.start_min, b.end_min, drag.delta)
  }

  const onPointerDown = (e: React.PointerEvent<HTMLElement>, b: DbTimetableBlock, mode: 'move' | 'resize') => {
    if (readOnly || e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { id: b.id, mode, startY: e.clientY, moved: false, delta: 0 }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const activeDrag = dragRef.current
    if (!activeDrag) return
    const dy = e.clientY - activeDrag.startY
    if (!activeDrag.moved && Math.abs(dy) < 4) return
    activeDrag.moved = true
    activeDrag.delta = snap(dy / ppm, DRAG_SNAP_MIN)
    setDrag({ id: activeDrag.id, mode: activeDrag.mode, delta: activeDrag.delta })
  }

  const onPointerUp = (b: DbTimetableBlock) => {
    const activeDrag = dragRef.current
    dragRef.current = null
    setDrag(null)
    if (!activeDrag) return
    if (!activeDrag.moved) {
      if (activeDrag.mode === 'move') setEditing({ kind: 'block', id: b.id })
      return
    }
    if (activeDrag.delta === 0) return
    const next = activeDrag.mode === 'move' ? shiftBlock(b.start_min, b.end_min, activeDrag.delta) : resizeEnd(b.start_min, b.end_min, activeDrag.delta)
    if (next.start === b.start_min && next.end === b.end_min) return
    // Items guests see may not overlap each other (the RSVP day view shows one at a time).
    const clash = b.guest_visible && !b.is_transport ? guestClash(blocks, b.day_id, b.id, next.start, next.end) : null
    if (clash) return setError(tr('guestOverlap', { a: b.title, b: clash.title, range: formatRange(clash.start_min, clash.end_min) }))
    const before = b
    setBlocks((prev) => prev.map((x) => (x.id === b.id ? { ...x, start_min: next.start, end_min: next.end } : x)))
    updateBlock(b.id, { start_min: next.start, end_min: next.end })
      .then((saved) => setBlocks((prev) => prev.map((x) => (x.id === saved.id ? saved : x))))
      .catch((err) => {
        setBlocks((prev) => prev.map((x) => (x.id === before.id ? before : x)))
        setError(errMsg(err, tr('somethingWrong')))
      })
  }

  const onPointerCancel = () => {
    dragRef.current = null
    setDrag(null)
  }

  const onGridClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (readOnly || !day || e.target !== e.currentTarget) return
    const rect = e.currentTarget.getBoundingClientRect()
    const start = Math.min(MAX_END_MIN - DRAG_SNAP_MIN, snap(range.from + (e.clientY - rect.top) / ppm, DRAG_SNAP_MIN))
    setEditing({ kind: 'new', start, end: Math.min(start + 60, MAX_END_MIN) })
  }

  const hours: number[] = []
  for (let m = range.from; m <= range.to; m += 60) hours.push(m)

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {/* Day switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {sortedDays.map((d) => {
          const active = d.id === day?.id
          const editOpen = editDayId === d.id
          return (
            <span
              key={d.id}
              className={`inline-flex items-center rounded-full border text-sm ${active ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
            >
              <button
                type="button"
                onClick={() => { setActiveDayId(d.id); setEditing(null); setEditDayId(null) }}
                aria-pressed={active}
                className={`py-1 pl-3 ${active && !readOnly ? 'pr-1.5' : 'pr-3'}`}
              >
                {d.label}{d.day_date ? ` · ${shortDay(d.day_date, locale)}` : <span className="ml-1 rounded bg-amber-100 px-1 text-[11px] text-amber-800">{tr('dayMissingDate')}</span>}
              </button>
              {/* Edit the selected day (name, date, delete): a pencil inside its own chip. */}
              {active && !readOnly && (
                <button
                  type="button"
                  aria-expanded={editOpen}
                  aria-label={d.day_date ? tr('editDayNamed', { day: d.label }) : tr('setDayDate', { day: d.label })}
                  title={d.day_date ? tr('editDayNamed', { day: d.label }) : tr('setDayDate', { day: d.label })}
                  onClick={() => setEditDayId(editOpen ? null : d.id)}
                  className={`mr-1 inline-flex h-6 w-6 items-center justify-center rounded-full ${editOpen ? 'bg-white text-brand-700' : !d.day_date ? 'bg-amber-200 text-amber-900 hover:bg-amber-100' : 'text-white/90 hover:bg-white/20'}`}
                >
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                    <path d="M11 2.5l2.5 2.5L6 12.5H3.5V10z" />
                  </svg>
                </button>
              )}
            </span>
          )
        })}
        {!readOnly && <button type="button" onClick={addDay} disabled={busy} className={btn}>{tr('addDay')}</button>}
        <span className="flex-1" />
        {!readOnly && <button type="button" onClick={() => setShowVendors(true)} className={btn}>{tr('vendorsCount', { count: vendors.length })}</button>}
        {!readOnly && day && <button type="button" onClick={() => setEditing({ kind: 'new', start: 18 * 60, end: 19 * 60 })} className={btnPrimary}>{tr('addBlock')}</button>}
      </div>

      {!day ? (
        <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-sm text-gray-600">{tr('noDaysYet')}</p>
          {!readOnly && <button type="button" onClick={addDay} disabled={busy} className={btnPrimary + ' mt-3'}>{tr('addFirstDay')}</button>}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            {vendors.length > 0 && (
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600" aria-label={tr('vendorColours')}>
                {vendors.map((v) => (
                  <span key={v.id} className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: v.colour }} />
                    {v.name}
                  </span>
                ))}
              </div>
            )}
            <span className="flex-1" />
            {!readOnly && <p className="text-[11px] text-gray-400">{tr('gridHelp')}</p>}
            <div className="inline-flex rounded-full border border-gray-200 bg-white p-0.5" role="group" aria-label={tr('zoom')}>
              {(Object.keys(ZOOMS) as Zoom[]).map((z) => (
                <button key={z} type="button" aria-pressed={zoom === z} onClick={() => setZoom(z)} className={`rounded-full px-2.5 py-0.5 text-xs ${zoom === z ? 'bg-gray-900 text-white' : 'text-gray-600 hover:text-gray-900'}`}>
                  {tr(`zoom_${z}`)}
                </button>
              ))}
            </div>
          </div>

          {!readOnly && <DayBar key={day.id} open={editDayId === day.id} day={day} blockCount={dayBlocks.length} setDays={setDays} setBlocks={setBlocks} setActiveDayId={setActiveDayId} run={run} />}

          <div data-tour="timetable-grid" className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
            {lanes.length > 0 && (
              <div className="flex border-b border-gray-100" style={{ minWidth: 64 + totalWeight * LANE_MIN_PX }}>
                <div className="w-16 shrink-0 border-r border-gray-100" />
                {lanes.map((lane) => {
                  const v = lane.vendorId ? vendorById.get(lane.vendorId) : undefined
                  const movable = lane.kind === 'vendor' && !readOnly
                  const i = vendorLanes.findIndex((l) => l.key === lane.key)
                  const left = movable && i > 0 ? vendorLanes[i - 1].vendorId : null
                  const right = movable && i < vendorLanes.length - 1 ? vendorLanes[i + 1].vendorId : null
                  return (
                    <div
                      key={lane.key}
                      style={{ flexGrow: laneWeights[lanes.indexOf(lane)] ?? 1, flexBasis: 0 }}
                      draggable={movable}
                      onDragStart={movable ? (e) => { setDragLane(lane.vendorId); e.dataTransfer.effectAllowed = 'move' } : undefined}
                      onDragEnd={() => setDragLane(null)}
                      onDragOver={movable && dragLane && dragLane !== lane.vendorId ? (e) => e.preventDefault() : undefined}
                      onDrop={movable ? (e) => { e.preventDefault(); if (dragLane && lane.vendorId) moveLane(dragLane, lane.vendorId); setDragLane(null) } : undefined}
                      title={movable ? tr('laneDragHelp') : undefined}
                      className={`group flex min-w-0 items-center gap-1.5 border-r border-gray-100 px-2 py-1.5 text-xs font-medium text-gray-700 last:border-r-0 ${movable ? 'cursor-grab' : ''} ${dragLane && dragLane === lane.vendorId ? 'opacity-50' : ''} ${dragLane && movable && dragLane !== lane.vendorId ? 'bg-brand-50/60' : ''}`}
                    >
                      {lane.kind === 'guests' ? (
                        <span className="rounded bg-brand-100 px-1 text-[10px] uppercase tracking-wide text-brand-800">{tr('guestsBadge')}</span>
                      ) : (
                        <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: v?.colour ?? NO_VENDOR_COLOUR }} />
                      )}
                      <span className="min-w-0 flex-1 truncate">{lane.kind === 'guests' ? tr('guestsTick') : lane.kind === 'none' ? tr('noVendorLane') : v?.name ?? '—'}</span>
                      {movable && (
                        <span className="flex shrink-0 gap-0.5 opacity-60 group-hover:opacity-100">
                          <button type="button" disabled={!left} onClick={() => left && moveLane(lane.vendorId!, left)} aria-label={tr('laneLeft', { name: v?.name ?? '' })} className="rounded px-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:invisible">‹</button>
                          <button type="button" disabled={!right} onClick={() => right && moveLane(lane.vendorId!, right)} aria-label={tr('laneRight', { name: v?.name ?? '' })} className="rounded px-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:invisible">›</button>
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
            <div className="flex" style={{ minWidth: Math.max(480, 64 + totalWeight * LANE_MIN_PX) }}>
              <div className="relative w-16 shrink-0 border-r border-gray-100" style={{ height: heightPx }} aria-hidden>
                {hours.map((m) => (
                  <span key={m} className="absolute right-2 -translate-y-1/2 text-xs text-gray-400" style={{ top: (m - range.from) * ppm }}>
                    {m === range.from ? '' : formatMin(m)}
                  </span>
                ))}
              </div>
              <div ref={gridRef} className={`relative flex-1 ${readOnly ? '' : 'cursor-cell'}`} style={{ height: heightPx }} onClick={onGridClick} data-testid="timetable-grid">
                {hours.map((m) => (
                  <div key={m} className="pointer-events-none absolute inset-x-0 border-t border-gray-100/80" style={{ top: (m - range.from) * ppm }} />
                ))}
                {zoom !== 'compact' && hours.slice(0, -1).map((m) => (
                  <div key={`h${m}`} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-gray-100/70" style={{ top: (m + 30 - range.from) * ppm }} />
                ))}
                {lanes.slice(1).map((lane, i) => (
                  <div key={lane.key} className="pointer-events-none absolute inset-y-0 border-l border-gray-100" style={{ left: `${(laneOffsets[i + 1] / totalWeight) * 100}%` }} />
                ))}
                {dayBlocks.map((b) => {
                  const t = previewTimes(b)
                  const layout = placement.get(b.id) ?? { lane: 0, col: 0, cols: 1 }
                  const w = laneWeights[layout.lane] ?? 1
                  const laneLeft = ((laneOffsets[layout.lane] + (layout.col / layout.cols) * w) / totalWeight) * 100
                  const laneWidth = (w / layout.cols / totalWeight) * 100
                  const v = b.vendor_id ? vendorById.get(b.vendor_id) : undefined
                  const bar = v?.colour ?? NO_VENDOR_COLOUR
                  // A light tint of the vendor's colour (hex + 22% alpha) with a solid bar on the left: dark text always reads.
                  const bg = v && /^#[0-9a-f]{6}$/i.test(v.colour) ? `${v.colour}38` : '#f3f4f6'
                  const height = Math.max(MIN_BLOCK_PX, (t.end - t.start) * ppm)
                  // What fits: two lines, one line (time + title), or just the title.
                  const fit = height >= 40 ? 'two' : height >= 24 ? 'one' : 'tiny'
                  const lane = lanes[layout.lane]
                  // The vendor's own column already names it; show it only in the guests / no-vendor columns.
                  const showVendor = !!v && lane?.kind !== 'vendor'
                  const full = `${b.title} · ${formatRange(t.start, t.end)}${v ? ` · ${v.name}` : ''}`
                  const isDragging = drag?.id === b.id
                  return (
                    <div
                      key={b.id}
                      role="button"
                      tabIndex={0}
                      aria-label={tr('blockAria', { title: b.title, range: formatRange(b.start_min, b.end_min) })}
                      title={full}
                      onKeyDown={(e) => { if (!readOnly && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setEditing({ kind: 'block', id: b.id }) } }}
                      onPointerDown={(e) => onPointerDown(e, b, 'move')}
                      onPointerMove={onPointerMove}
                      onPointerUp={() => onPointerUp(b)}
                      onPointerCancel={onPointerCancel}
                      className={`absolute touch-none select-none overflow-hidden rounded-md border text-left transition-shadow hover:z-10 hover:shadow-md ${isDragging ? 'z-20 cursor-grabbing opacity-90 ring-2 ring-brand-600' : readOnly ? '' : 'cursor-grab'} ${editing?.kind === 'block' && editing.id === b.id ? 'ring-2 ring-brand-600' : ''}`}
                      style={{
                        top: (t.start - range.from) * ppm,
                        height,
                        left: `calc(${laneLeft}% + 2px)`,
                        width: `calc(${laneWidth}% - 4px)`,
                        background: bg,
                        color: '#111827',
                        borderColor: 'rgba(0,0,0,0.08)',
                        borderLeft: `3px solid ${bar}`,
                      }}
                    >
                      {fit === 'two' ? (
                        <div className="px-2 py-1 text-xs leading-tight">
                          <p className="flex items-center gap-1 truncate font-medium">
                            {b.is_transport && <BusIcon />}
                            <span className="truncate">{b.title}</span>
                          </p>
                          <p className="truncate tabular-nums opacity-70">{formatRange(t.start, t.end)}{showVendor ? ` · ${v!.name}` : ''}</p>
                        </div>
                      ) : (
                        <p className={`flex items-center gap-1 truncate px-2 leading-none ${fit === 'one' ? 'h-full text-xs' : 'h-full text-[10px]'}`}>
                          {b.is_transport && <BusIcon />}
                          {fit === 'one' && <span className="shrink-0 tabular-nums opacity-70">{formatMin(t.start)}</span>}
                          <span className="truncate font-medium">{b.title}</span>
                        </p>
                      )}
                      <div
                        onPointerDown={(e) => onPointerDown(e, b, 'resize')}
                        onPointerMove={onPointerMove}
                        onPointerUp={() => onPointerUp(b)}
                        onPointerCancel={onPointerCancel}
                        className="group absolute inset-x-0 bottom-0 flex h-2.5 cursor-ns-resize items-end justify-center pb-0.5"
                        aria-hidden
                        title={tr('dragToResize')}
                      >
                        <span className="h-0.5 w-6 rounded-full bg-black/20 group-hover:bg-black/40" />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </>
      )}

      {editing && day && (
        <BlockPanel
          key={editing.kind === 'block' ? editing.id : `new-${editing.start}`}
          projectId={projectId}
          day={day}
          block={editingBlock}
          initialStart={editing.kind === 'new' ? editing.start : undefined}
          initialEnd={editing.kind === 'new' ? editing.end : undefined}
          vendors={vendors}
          categories={categories ?? []}
          blocks={blocks}
          setBlocks={setBlocks}
          onManageVendors={() => setShowVendors(true)}
          onClose={() => setEditing(null)}
        />
      )}

      {showVendors && (
        <VendorManager teamId={teamId} categories={categories} vendors={vendors} setVendors={setVendors} setBlocks={setBlocks} onClose={() => setShowVendors(false)} />
      )}
    </div>
  )
}

function shortDay(iso: string, locale: Locale): string {
  const d = new Date(`${iso}T00:00:00`)
  return d.toLocaleDateString(INTL_TAG[locale], { weekday: 'short', day: 'numeric', month: 'short' })
}

// ── Day bar: rename, date, delete ────────────────────────────────────────────

function DayBar(p: {
  day: DbProjectDay
  blockCount: number
  setDays: Dispatch<SetStateAction<DbProjectDay[]>>
  setBlocks: Dispatch<SetStateAction<DbTimetableBlock[]>>
  setActiveDayId: (id: string | null) => void
  run: (fn: () => Promise<void>) => Promise<void>
  open: boolean
}) {
  const tr = useTranslations('Timetable')
  const { day } = p
  const [label, setLabel] = useState(day.label)
  const [date, setDate] = useState(day.day_date ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const dirty = label.trim() !== day.label || date !== (day.day_date ?? '')

  const save = () =>
    p.run(async () => {
      if (!label.trim()) throw new Error(tr('dayNeedsName'))
      if (!date) throw new Error(tr('dayDateRequired'))
      const saved = await updateDay(day.id, { label, day_date: date })
      p.setDays((prev) => prev.map((d) => (d.id === saved.id ? saved : d)))
    })

  const remove = () =>
    p.run(async () => {
      await deleteDay(day.id)
      p.setDays((prev) => prev.filter((d) => d.id !== day.id))
      p.setBlocks((prev) => prev.filter((b) => b.day_id !== day.id))
      p.setActiveDayId(null)
    })

  if (!p.open) return null

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm">
      <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} aria-label={tr('dayName')} className={input + ' w-44'} />
      <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} aria-label={tr('dayDate')} className={input + (date ? '' : ' border-amber-400')} />
      {dirty && <button type="button" onClick={save} className={btn}>{tr('saveDay')}</button>}
      <span className="flex-1" />
      {confirmDelete ? (
        <span className="flex items-center gap-2 text-xs text-gray-700">
          {tr('deleteDayQ', { extra: p.blockCount > 0 ? tr('andItsBlocks', { count: p.blockCount }) : '' })}
          <button type="button" onClick={remove} className={btn + ' border-red-300 text-red-700'}>{tr('yesDelete')}</button>
          <button type="button" onClick={() => setConfirmDelete(false)} className={btn}>{tr('cancel')}</button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirmDelete(true)} className={btn}>{tr('deleteDay')}</button>
      )}
    </div>
  )
}

// ── Block editor ─────────────────────────────────────────────────────────────

function BlockPanel(p: {
  projectId: string
  day: DbProjectDay
  block: DbTimetableBlock | null
  initialStart?: number
  initialEnd?: number
  vendors: DbTeamVendor[]
  /** To tell transport vendors (their items may overlap other guest items). */
  categories: DbTeamCategory[]
  /** All blocks, to refuse a guest item that overlaps another one. */
  blocks: DbTimetableBlock[]
  setBlocks: Dispatch<SetStateAction<DbTimetableBlock[]>>
  onManageVendors: () => void
  onClose: () => void
}) {
  const tr = useTranslations('Timetable')
  const { block } = p
  const [title, setTitle] = useState(block?.title ?? '')
  const [start, setStart] = useState(formatClock(block?.start_min ?? p.initialStart ?? 18 * 60))
  const [end, setEnd] = useState(formatClock(block?.end_min ?? p.initialEnd ?? 19 * 60))
  // "+1": the block starts after midnight but stays on this day's timetable (e.g. a bus at 00:30 after the wedding).
  const [nextDay, setNextDay] = useState((block?.start_min ?? p.initialStart ?? 0) >= 1440)
  const [vendorId, setVendorId] = useState(block?.vendor_id ?? '')
  const [person, setPerson] = useState(block?.person ?? '')
  const [notes, setNotes] = useState(block?.notes ?? '')
  const [forGuests, setForGuests] = useState(block?.guest_visible ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const save = async () => {
    setError(null)
    if (!title.trim()) return setError(tr('blockNeedsTitle'))
    const t = resolveTimes(start, end, tr, nextDay)
    if (!t.ok) return setError(t.error)
    const clash = forGuests && !isTransportVendor(vendorId, p.vendors, p.categories) ? guestClash(p.blocks, p.day.id, block?.id ?? null, t.start, t.end) : null
    if (clash) return setError(tr('guestOverlap', { a: title.trim(), b: clash.title, range: formatRange(clash.start_min, clash.end_min) }))
    setBusy(true)
    try {
      const fields = {
        title,
        start_min: t.start,
        end_min: t.end,
        vendor_id: vendorId || null,
        person: person.trim() || null,
        notes: notes.trim() || null,
        guest_visible: forGuests,
      }
      if (block) {
        const saved = await updateBlock(block.id, fields)
        p.setBlocks((prev) => prev.map((x) => (x.id === saved.id ? saved : x)))
      } else {
        const saved = await createBlock(p.projectId, p.day.id, fields)
        p.setBlocks((prev) => [...prev, saved])
      }
      p.onClose()
    } catch (e) {
      setError(errMsg(e, tr('somethingWrong')))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!block) return
    setBusy(true)
    setError(null)
    try {
      await deleteBlock(block.id)
      p.setBlocks((prev) => prev.filter((x) => x.id !== block.id))
      p.onClose()
    } catch (e) {
      setError(errMsg(e, tr('somethingWrong')))
      setBusy(false)
    }
  }

  const label = 'block text-xs font-medium text-gray-600 mb-1'
  const parsed = resolveTimes(start, end, tr, nextDay)
  // Typed an early-morning start without "+1": probably meant after midnight.
  const startClock = parseTime(start)
  const suggestNextDay = !nextDay && startClock !== null && startClock < 6 * 60

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/20" onClick={p.onClose}>
      <aside
        role="dialog"
        aria-label={block ? tr('editBlock') : tr('newBlock')}
        className="h-full w-full max-w-sm space-y-4 overflow-y-auto bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium text-gray-900">{block ? tr('editBlock') : tr('newBlock')}</h2>
          <button type="button" onClick={p.onClose} className={btn} aria-label={tr('close')}>✕</button>
        </div>

        <div>
          <label className={label} htmlFor="tb-title">{tr('title')}</label>
          <input id="tb-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={tr('titlePlaceholder')} className={input + ' w-full'} autoFocus />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={label} htmlFor="tb-start">{tr('start')}</label>
            <input id="tb-start" value={start} onChange={(e) => setStart(e.target.value)} placeholder="18:00" className={input + ' w-full'} />
            <label className="mt-1.5 flex items-center gap-1.5 text-xs text-gray-600" title={tr('nextDayHelp')}>
              <input type="checkbox" checked={nextDay} onChange={(e) => setNextDay(e.target.checked)} />
              <span className={`rounded px-1 font-medium ${nextDay ? 'bg-brand-100 text-brand-800' : 'bg-gray-100 text-gray-600'}`}>+1</span>
              {tr('nextDay')}
            </label>
          </div>
          <div>
            <label className={label} htmlFor="tb-end">{tr('end')}</label>
            <input id="tb-end" value={end} onChange={(e) => setEnd(e.target.value)} placeholder="19:00" className={input + ' w-full'} />
          </div>
        </div>
        <p className="text-xs text-gray-500">
          {parsed.ok ? tr('rangeDuration', { range: formatRange(parsed.start, parsed.end), duration: durationLabel(parsed.start, parsed.end) }) : parsed.error}
          {parsed.ok && parsed.end >= 1440 ? tr('afterMidnightNote') : ''}
        </p>
        {suggestNextDay && <p className="text-xs text-amber-700">{tr('nextDaySuggest', { time: start.trim() })}</p>}

        <div>
          <label className={label} htmlFor="tb-vendor">{tr('vendor')}</label>
          <div className="flex gap-1.5">
            <select id="tb-vendor" value={vendorId} onChange={(e) => setVendorId(e.target.value)} className={input + ' min-w-0 flex-1'}>
              <option value="">{tr('noVendor')}</option>
              {p.vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
            <button type="button" onClick={p.onManageVendors} className={btn}>{tr('manage')}</button>
          </div>
        </div>

        <div>
          <label className={label} htmlFor="tb-person">{tr('personInCharge')}</label>
          <input id="tb-person" value={person} onChange={(e) => setPerson(e.target.value)} maxLength={120} className={input + ' w-full'} />
        </div>

        <div>
          <label className={label} htmlFor="tb-notes">{tr('notes')}</label>
          <textarea id="tb-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={3} className={input + ' w-full'} />
        </div>

        <label className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${forGuests ? 'border-brand-200 bg-brand-50' : 'border-gray-200'}`}>
          <input type="checkbox" checked={forGuests} onChange={(e) => setForGuests(e.target.checked)} className="mt-0.5" />
          <span>
            <span className="font-medium text-gray-900">{tr('guestsTick')}</span>
            <span className="block text-xs text-gray-500">{tr('guestsTickHelp')}</span>
          </span>
        </label>

        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

        <div className="flex items-center gap-2">
          <button type="button" onClick={save} disabled={busy} className={btnPrimary}>{block ? tr('save') : tr('addBlockBtn')}</button>
          <button type="button" onClick={p.onClose} className={btn}>{tr('cancel')}</button>
          <span className="flex-1" />
          {block && (confirmDelete ? (
            <button type="button" onClick={remove} disabled={busy} className={btn + ' border-red-300 text-red-700'}>{tr('confirmDelete')}</button>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className={btn}>{tr('delete')}</button>
          ))}
        </div>
      </aside>
    </div>
  )
}

/** "18:00" for the editor fields (no "(+1)" suffix, so it round-trips through parseTime). */
function formatClock(min: number): string {
  const m = ((min % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

// ── Vendor manager ───────────────────────────────────────────────────────────

const EMPTY_VENDOR: VendorInput = { name: '', colour: '#6366f1', contact_name: null, phone: null, email: null, instagram: null, notes: null, category_id: null }

function VendorManager(p: {
  teamId: string
  categories: DbTeamCategory[]
  vendors: DbTeamVendor[]
  setVendors: Dispatch<SetStateAction<DbTeamVendor[]>>
  setBlocks: Dispatch<SetStateAction<DbTimetableBlock[]>>
  onClose: () => void
}) {
  const tr = useTranslations('Timetable')
  const [editingId, setEditingId] = useState<string | 'new' | null>(p.vendors.length === 0 ? 'new' : null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && p.onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [p])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={p.onClose}>
      <div role="dialog" aria-label={tr('vendors')} className="max-h-[85vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-medium text-gray-900">{tr('vendors')}</h2>
          <button type="button" onClick={p.onClose} className={btn} aria-label={tr('close')}>✕</button>
        </div>
        <p className="text-xs text-gray-500">{tr('vendorsShared')}</p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {p.vendors.map((v) => (
            <li key={v.id} className="p-2">
              {editingId === v.id ? (
                <VendorForm
                  key={v.id}
                  categories={p.categories}
                  linked={!!v.rental_company_id}
                  initial={toInput(v)}
                  submitLabel={tr('save')}
                  onCancel={() => setEditingId(null)}
                  onSubmit={async (input) => {
                    const saved = await updateVendor(v.id, input)
                    p.setVendors((prev) => prev.map((x) => (x.id === saved.id ? saved : x)).sort(byName))
                    setEditingId(null)
                  }}
                  onDelete={async () => {
                    await deleteVendor(v.id)
                    p.setVendors((prev) => prev.filter((x) => x.id !== v.id))
                    // The database untags the blocks (on delete set null); mirror that here.
                    p.setBlocks((prev) => prev.map((b) => (b.vendor_id === v.id ? { ...b, vendor_id: null } : b)))
                    setEditingId(null)
                  }}
                  setError={setError}
                />
              ) : (
                <div className="flex items-center gap-2 text-sm">
                  <span className="inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: v.colour }} />
                  <span className="min-w-0 flex-1 truncate text-gray-900">{v.name}</span>
                  {v.rental_company_id && <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[11px] text-brand-800" title={tr('linkedVendorHint')}>{tr('linkedVendor')}</span>}
                  <button type="button" onClick={() => { setError(null); setEditingId(v.id) }} className={btn}>{tr('edit')}</button>
                </div>
              )}
            </li>
          ))}
          {p.vendors.length === 0 && <li className="p-3 text-sm text-gray-500">{tr('noVendorsYet')}</li>}
        </ul>

        {editingId === 'new' ? (
          <VendorForm
            categories={p.categories}
            initial={EMPTY_VENDOR}
            submitLabel={tr('addVendor')}
            onCancel={() => setEditingId(null)}
            onSubmit={async (input) => {
              const created = await createVendor(p.teamId, input)
              p.setVendors((prev) => [...prev, created].sort(byName))
              setEditingId(null)
            }}
            setError={setError}
          />
        ) : (
          <button type="button" onClick={() => { setError(null); setEditingId('new') }} className={btn}>{tr('newVendor')}</button>
        )}
      </div>
    </div>
  )
}

const byName = (a: DbTeamVendor, b: DbTeamVendor) => a.name.localeCompare(b.name)
const toInput = (v: DbTeamVendor): VendorInput => ({
  name: v.name, colour: v.colour, contact_name: v.contact_name, phone: v.phone, email: v.email, instagram: v.instagram, notes: v.notes,
  category_id: v.category_id,
})

function VendorForm(p: {
  /** The team's category list; the vendor's category is picked from it. */
  categories: DbTeamCategory[]
  /** A Venuria vendor account: name and contact details come from it and can't be edited here. */
  linked?: boolean
  initial: VendorInput
  submitLabel: string
  onSubmit: (input: VendorInput) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
  setError: (m: string | null) => void
}) {
  const tr = useTranslations('Timetable')
  const [f, setF] = useState({
    name: p.initial.name, colour: p.initial.colour, contact_name: p.initial.contact_name ?? '', phone: p.initial.phone ?? '',
    email: p.initial.email ?? '', instagram: p.initial.instagram ?? '', notes: p.initial.notes ?? '',
    category_id: p.initial.category_id ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }))
  const nul = (s: string) => s.trim() || null

  const guard = async (fn: () => Promise<void>) => {
    p.setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      const m = errMsg(e, tr('somethingWrong'))
      p.setError(/duplicate|unique/i.test(m) ? tr('vendorDuplicate') : m)
      setBusy(false)
    }
  }

  const submit = () =>
    guard(async () => {
      if (!f.name.trim()) throw new Error(tr('vendorNeedsName'))
      await p.onSubmit({
        name: f.name, colour: f.colour, contact_name: nul(f.contact_name), phone: nul(f.phone),
        email: nul(f.email), instagram: nul(f.instagram), notes: nul(f.notes), category_id: f.category_id || null,
      })
    })

  return (
    <div className="space-y-2 text-sm">
      {p.linked && <p className="rounded-lg bg-brand-50 px-2 py-1.5 text-xs text-brand-800">{tr('linkedVendorHint')}</p>}
      <div className="flex gap-2">
        <input value={f.name} onChange={set('name')} disabled={p.linked} maxLength={80} placeholder={tr('vendorName')} aria-label={tr('vendorName')} className={input + ' min-w-0 flex-1'} />
        <input type="color" value={f.colour} onChange={set('colour')} aria-label={tr('vendorColour')} className="h-8 w-10 cursor-pointer rounded-lg border border-gray-300 bg-white p-0.5" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input value={f.contact_name} onChange={set('contact_name')} disabled={p.linked} maxLength={120} placeholder={tr('contactName')} aria-label={tr('contactName')} className={input} />
        <input value={f.phone} onChange={set('phone')} disabled={p.linked} maxLength={40} placeholder={tr('phone')} aria-label={tr('phone')} className={input} />
        <input value={f.email} onChange={set('email')} disabled={p.linked} maxLength={120} placeholder={tr('email')} aria-label={tr('email')} className={input} />
        <input value={f.instagram} onChange={set('instagram')} disabled={p.linked} maxLength={60} placeholder={tr('instagramHandle')} aria-label={tr('instagram')} className={input} />
      </div>
      <select value={f.category_id} onChange={set('category_id')} aria-label={tr('vendorCategory')} className={input + ' w-full'}>
        <option value="">{tr('vendorNoCategory')}</option>
        {p.categories.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <textarea value={f.notes} onChange={set('notes')} maxLength={500} rows={2} placeholder={tr('vendorNotes')} aria-label={tr('vendorNotes')} className={input + ' w-full'} />
      <div className="flex items-center gap-2">
        <button type="button" onClick={submit} disabled={busy} className={btnPrimary}>{p.submitLabel}</button>
        <button type="button" onClick={p.onCancel} disabled={busy} className={btn}>{tr('cancel')}</button>
        <span className="flex-1" />
        {p.onDelete && (confirmDelete ? (
          <button type="button" disabled={busy} onClick={() => guard(p.onDelete!)} className={btn + ' border-red-300 text-red-700'} title={tr('deleteKeepsBlocks')}>{tr('confirmDelete')}</button>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className={btn}>{tr('delete')}</button>
        ))}
      </div>
    </div>
  )
}

/** Another item guests see on the same day that the given times would overlap, if any. Transport items may overlap. */
function guestClash(blocks: DbTimetableBlock[], dayId: string, selfId: string | null, start: number, end: number): DbTimetableBlock | null {
  return blocks.find((o) => o.id !== selfId && o.day_id === dayId && o.guest_visible && !o.is_transport && o.start_min < end && start < o.end_min) ?? null
}

function BusIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3 shrink-0 opacity-70" aria-hidden>
      <rect x="4" y="3" width="16" height="15" rx="2.5" />
      <path d="M4 11h16M8 21v-3M16 21v-3" />
    </svg>
  )
}
