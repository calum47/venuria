'use client'

import type { ChairView, RoomMap, ShapeRect, TableView } from '@/lib/seatFinder'

/** One shape (cm, centre + rotation) as SVG. */
function Shape({ s, className }: { s: ShapeRect; className: string }) {
  if (s.round) return <circle cx={s.x} cy={s.y} r={s.w / 2} className={className} />
  return <rect x={s.x - s.w / 2} y={s.y - s.d / 2} width={s.w} height={s.d} rx={Math.min(s.w, s.d) * 0.08} transform={`rotate(${s.rot} ${s.x} ${s.y})`} className={className} />
}

type Pt = { x: number; y: number }

/** Closest point of the table's outline to `p` (round, or a rotated rectangle). */
function nearestOnTable(t: ShapeRect, p: Pt): Pt {
  if (t.round) {
    const dx = p.x - t.x
    const dy = p.y - t.y
    const len = Math.hypot(dx, dy) || 1
    return { x: t.x + (dx / len) * (t.w / 2), y: t.y + (dy / len) * (t.w / 2) }
  }
  const r = (t.rot * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  // Into the table's own frame, clamp to the rectangle, and back.
  const lx = (p.x - t.x) * cos + (p.y - t.y) * sin
  const ly = -(p.x - t.x) * sin + (p.y - t.y) * cos
  const cx = Math.max(-t.w / 2, Math.min(t.w / 2, lx))
  const cy = Math.max(-t.d / 2, Math.min(t.d / 2, ly))
  return { x: t.x + cx * cos - cy * sin, y: t.y + cx * sin + cy * cos }
}


/**
 * A table seen from above as a place setting: a plate on the table in front of each chair, the chair facing it, and the
 * seat number outside. `mineId` = the chair of the person who searched (filled, "You"); `selectedId` = the seat tapped
 * (ringed). Tapping a plate or chair calls `onPick`. `eyebrow` ("TABLE") sits above `label` ("8") in the middle.
 */
export function TableDrawing({
  table,
  label,
  eyebrow,
  youLabel,
  mineId,
  selectedId,
  onPick,
  ariaLabel,
}: {
  table: TableView
  label: string
  eyebrow?: string
  youLabel?: string
  mineId?: string | null
  selectedId?: string | null
  onPick?: (chair: ChairView) => void
  ariaLabel: string
}) {
  const minDim = Math.min(table.shape.w, table.shape.d)
  // Plates and text follow the table's size, so a small sweetheart table reads like a big round one.
  const plateR = Math.max(6, Math.min(12, minDim * 0.12))
  const seats = table.chairs.map((c) => {
    const edge = nearestOnTable(table.shape, c)
    const dx = edge.x - c.x
    const dy = edge.y - c.y
    const len = Math.hypot(dx, dy) || 1
    const ux = dx / len
    const uy = dy / len
    const outer = Math.max(c.w, c.d) / 2 + 16
    return {
      c,
      plate: { x: edge.x + ux * (plateR + 4), y: edge.y + uy * (plateR + 4) },
      tag: { x: c.x - ux * outer, y: c.y - uy * outer },
    }
  })
  const pts = [
    ...seats.flatMap((s) => [s.tag, { x: s.c.x, y: s.c.y }]),
    ...(table.shape.round
      ? [{ x: table.shape.x - table.shape.w / 2, y: table.shape.y - table.shape.w / 2 }, { x: table.shape.x + table.shape.w / 2, y: table.shape.y + table.shape.w / 2 }]
      : [{ x: table.shape.x - Math.hypot(table.shape.w, table.shape.d) / 2, y: table.shape.y - Math.hypot(table.shape.w, table.shape.d) / 2 }, { x: table.shape.x + Math.hypot(table.shape.w, table.shape.d) / 2, y: table.shape.y + Math.hypot(table.shape.w, table.shape.d) / 2 }]),
  ]
  const pad = 22
  const minX = Math.min(...pts.map((p) => p.x)) - pad
  const minY = Math.min(...pts.map((p) => p.y)) - pad
  const w = Math.max(...pts.map((p) => p.x)) + pad - minX
  const h = Math.max(...pts.map((p) => p.y)) + pad - minY
  // Small tables: the plates leave little room, so the label is smaller and has no "TABLE" above it.
  const roomy = minDim >= 100
  const centreSize = roomy ? Math.max(22, Math.min(44, minDim / 4)) : Math.max(12, minDim / 4.5)
  const showEyebrow = !!eyebrow && roomy
  const tagSize = Math.max(8, Math.min(13, w / 26))
  const maxWidthPx = Math.round(Math.max(220, Math.min(384, w * 1.4)))

  return (
    <svg viewBox={`${minX} ${minY} ${w} ${h}`} className="mx-auto block h-auto w-full" style={{ maxWidth: maxWidthPx }} role="img" aria-label={ariaLabel}>
      <Shape s={table.shape} className="fill-brand-50 stroke-brand-300" />
      {showEyebrow && (
        <text x={table.shape.x} y={table.shape.y - centreSize * 0.62} textAnchor="middle" dominantBaseline="central" className="fill-gray-400" style={{ fontSize: centreSize * 0.34, letterSpacing: '0.2em' }}>
          {eyebrow.toUpperCase()}
        </text>
      )}
      <text x={table.shape.x} y={table.shape.y + (showEyebrow ? centreSize * 0.18 : 0)} textAnchor="middle" dominantBaseline="central" className="fill-gray-800 font-serif" style={{ fontSize: centreSize }}>
        {label}
      </text>
      {seats.map(({ c, plate, tag }) => {
        const mine = c.id === mineId
        const selected = c.id === selectedId
        const empty = !c.guestName && !mine
        return (
          <g
            key={c.id}
            onClick={onPick ? () => onPick(c) : undefined}
            className={onPick ? 'cursor-pointer' : undefined}
            role={onPick ? 'button' : undefined}
            aria-label={onPick ? `${c.n}${c.guestName ? ` · ${c.guestName}` : ''}` : undefined}
          >
            {/* Bigger invisible target, so a finger can tap a seat easily. */}
            {onPick && <circle cx={c.x} cy={c.y} r={Math.max(c.w, c.d) * 0.8} className="fill-transparent" />}
            <circle
              cx={plate.x}
              cy={plate.y}
              r={plateR}
              strokeWidth={mine || selected ? 2.5 : 1.2}
              className={`transition-colors duration-300 ${mine ? 'fill-white stroke-brand-600' : selected ? 'fill-white stroke-brand-500' : empty ? 'fill-white/60 stroke-brand-100' : 'fill-white stroke-brand-200'}`}
            />
            <rect
              x={c.x - (c.w * 0.62) / 2}
              y={c.y - (c.d * 0.46) / 2}
              width={c.w * 0.62}
              height={c.d * 0.46}
              rx={Math.min(c.w, c.d) * 0.16}
              transform={`rotate(${c.rot} ${c.x} ${c.y})`}
              strokeWidth={1.5}
              strokeDasharray={empty ? '3 3' : undefined}
              className={`transition-colors duration-300 ${mine ? 'fill-brand-600 stroke-brand-600' : selected ? 'fill-brand-100 stroke-brand-500' : empty ? 'fill-white stroke-gray-200' : 'fill-white stroke-gray-300'}`}
            />
            <text
              x={tag.x}
              y={tag.y}
              textAnchor="middle"
              dominantBaseline="central"
              className={mine ? 'fill-brand-700 font-semibold' : selected ? 'fill-brand-700 font-semibold' : empty ? 'fill-gray-300' : 'fill-gray-500'}
              style={{ fontSize: tagSize, pointerEvents: 'none' }}
            >
              {mine && youLabel ? youLabel : c.n}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** The room with every table, each showing its number (never its label); the guest's table is filled and pulses gently. */
export function RoomMiniMap({ map, highlightId, ariaLabel, onPickTable, className = 'mx-auto block h-auto w-full max-w-md' }: {
  map: RoomMap
  highlightId: string
  ariaLabel: string
  /** When set, each table can be tapped (the couple's seating page). */
  onPickTable?: (tableId: string) => void
  className?: string
}) {
  const pad = Math.max(map.bounds.w, map.bounds.h) * 0.04
  const vb = `${map.bounds.minX - pad} ${map.bounds.minY - pad} ${map.bounds.w + pad * 2} ${map.bounds.h + pad * 2}`
  const font = Math.max(map.bounds.w, map.bounds.h) / 34
  return (
    <svg viewBox={vb} className={className} role={onPickTable ? 'group' : 'img'} aria-label={ariaLabel}>
      {map.polygon.length >= 3 ? (
        <polygon points={map.polygon.map((p) => `${p.x},${p.y}`).join(' ')} className="fill-gray-50 stroke-gray-300" strokeWidth={font / 6} />
      ) : (
        <rect x={map.bounds.minX} y={map.bounds.minY} width={map.bounds.w} height={map.bounds.h} className="fill-gray-50 stroke-gray-200" strokeWidth={font / 6} />
      )}
      {map.tables.map((t) => {
        const mine = t.id === highlightId
        return (
          <g
            key={t.id}
            {...(onPickTable
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': String(t.number),
                  className: 'cursor-pointer outline-none transition-opacity hover:opacity-70 focus-visible:opacity-70',
                  onClick: () => onPickTable(t.id),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onPickTable(t.id)
                    }
                  },
                }
              : {})}
          >
            {mine && (
              <circle cx={t.shape.x} cy={t.shape.y} r={Math.max(t.shape.w, t.shape.d) * 0.9} className="fill-brand-300/40 motion-safe:animate-pulse" />
            )}
            {t.chairs.map((c, k) => (
              <Shape key={k} s={c} className={mine ? 'fill-brand-200 stroke-brand-400' : 'fill-gray-100 stroke-gray-300'} />
            ))}
            <Shape s={t.shape} className={mine ? 'fill-brand-600 stroke-brand-800' : 'fill-white stroke-gray-300'} />
            <text x={t.shape.x} y={t.shape.y} textAnchor="middle" dominantBaseline="central" className={mine ? 'fill-white font-semibold' : 'fill-gray-500'} style={{ fontSize: mine ? font * 1.15 : font }}>
              {t.number}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
