'use client'

import type { ChairView, RoomMap, ShapeRect, TableView } from '@/lib/seatFinder'

/** One shape (cm, centre + rotation) as SVG. */
function Shape({ s, className }: { s: ShapeRect; className: string }) {
  if (s.round) return <circle cx={s.x} cy={s.y} r={s.w / 2} className={className} />
  return <rect x={s.x - s.w / 2} y={s.y - s.d / 2} width={s.w} height={s.d} rx={Math.min(s.w, s.d) * 0.08} transform={`rotate(${s.rot} ${s.x} ${s.y})`} className={className} />
}

function boundsOf(shapes: ShapeRect[], pad: number) {
  const xs: number[] = []
  const ys: number[] = []
  for (const s of shapes) {
    const r = Math.hypot(s.w, s.d) / 2
    xs.push(s.x - r, s.x + r)
    ys.push(s.y - r, s.y + r)
  }
  const minX = Math.min(...xs) - pad
  const minY = Math.min(...ys) - pad
  return { minX, minY, w: Math.max(...xs) + pad - minX, h: Math.max(...ys) + pad - minY }
}

/**
 * A table with its numbered chairs. `mineId` = the chair of the person who searched (filled); `selectedId` = the chair
 * picked in the list below (ringed). Tapping a chair calls `onPick`.
 */
export function TableDrawing({
  table,
  label,
  mineId,
  selectedId,
  onPick,
  ariaLabel,
}: {
  table: TableView
  label: string
  mineId?: string | null
  selectedId?: string | null
  onPick?: (chair: ChairView) => void
  ariaLabel: string
}) {
  const b = boundsOf([table.shape, ...table.chairs], 28)
  const fontSize = Math.max(14, Math.min(28, Math.min(table.shape.w, table.shape.d) / 5))
  return (
    <svg viewBox={`${b.minX} ${b.minY} ${b.w} ${b.h}`} className="mx-auto block h-auto w-full max-w-sm" role="img" aria-label={ariaLabel}>
      <Shape s={table.shape} className="fill-white stroke-gray-400" />
      <text x={table.shape.x} y={table.shape.y} textAnchor="middle" dominantBaseline="central" className="fill-gray-700 font-serif" style={{ fontSize }}>
        {label}
      </text>
      {table.chairs.map((c) => {
        const mine = c.id === mineId
        const selected = c.id === selectedId
        // Chairs are drawn as round seats (easier to read and tap than the editor's rotated squares).
        const r = Math.max(16, Math.min(c.w, c.d) * 0.55)
        return (
          <g
            key={c.id}
            onClick={onPick ? () => onPick(c) : undefined}
            className={onPick ? 'cursor-pointer' : undefined}
            role={onPick ? 'button' : undefined}
            aria-label={onPick ? `${c.n}${c.guestName ? ` · ${c.guestName}` : ''}` : undefined}
          >
            <circle
              cx={c.x}
              cy={c.y}
              r={r}
              strokeWidth={selected || mine ? 3 : 1.5}
              strokeDasharray={!c.guestName && !mine ? '4 3' : undefined}
              className={`transition-colors duration-300 ${
                mine
                  ? `fill-brand-600 ${selected ? 'stroke-brand-900' : 'stroke-brand-700'}`
                  : selected
                    ? 'fill-brand-100 stroke-brand-600'
                    : c.guestName
                      ? 'fill-white stroke-gray-400'
                      : 'fill-white stroke-gray-300'
              }`}
            />
            <text
              x={c.x}
              y={c.y}
              textAnchor="middle"
              dominantBaseline="central"
              className={mine ? 'fill-white font-semibold' : selected ? 'fill-brand-800 font-semibold' : c.guestName ? 'fill-gray-700' : 'fill-gray-400'}
              style={{ fontSize: r * 0.9, pointerEvents: 'none' }}
            >
              {c.n}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** The room with every table; the guest's table is filled and pulses gently. */
export function RoomMiniMap({ map, highlightId, ariaLabel }: { map: RoomMap; highlightId: string; ariaLabel: string }) {
  const pad = Math.max(map.bounds.w, map.bounds.h) * 0.04
  const vb = `${map.bounds.minX - pad} ${map.bounds.minY - pad} ${map.bounds.w + pad * 2} ${map.bounds.h + pad * 2}`
  const font = Math.max(map.bounds.w, map.bounds.h) / 34
  return (
    <svg viewBox={vb} className="mx-auto block h-auto w-full max-w-md" role="img" aria-label={ariaLabel}>
      {map.polygon.length >= 3 ? (
        <polygon points={map.polygon.map((p) => `${p.x},${p.y}`).join(' ')} className="fill-gray-50 stroke-gray-300" strokeWidth={font / 6} />
      ) : (
        <rect x={map.bounds.minX} y={map.bounds.minY} width={map.bounds.w} height={map.bounds.h} className="fill-gray-50 stroke-gray-200" strokeWidth={font / 6} />
      )}
      {map.tables.map((t) => {
        const mine = t.id === highlightId
        return (
          <g key={t.id}>
            {mine && (
              <circle cx={t.shape.x} cy={t.shape.y} r={Math.max(t.shape.w, t.shape.d) * 0.9} className="fill-brand-300/40 motion-safe:animate-pulse" />
            )}
            <Shape s={t.shape} className={mine ? 'fill-brand-600 stroke-brand-800' : 'fill-white stroke-gray-300'} />
            <text x={t.shape.x} y={t.shape.y} textAnchor="middle" dominantBaseline="central" className={mine ? 'fill-white font-semibold' : 'fill-gray-500'} style={{ fontSize: mine ? font * 1.15 : font }}>
              {t.label ? (t.label.length > 4 ? t.label.slice(0, 4) : t.label) : t.number}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
