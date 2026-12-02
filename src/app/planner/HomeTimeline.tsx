'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'

export type TimelineWedding = { id: string; title: string; date: string }

const MONTHS = 12
const ROW_H = 40
const LABEL_GAP = 6
const MAX_ROWS = 3

const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
const monthStart = (y: number, m0: number) => Date.UTC(y, m0, 1)

type Placed = { w: TimelineWedding; x: number; left: number; alignRight: boolean; side: 'below' | 'above'; row: number }

/**
 * Weddings on a 12-month line. Months are small ticks; a wedding is a dot with a thin leader down to its label.
 * Labels sit below the line in rows; only when too many would collide do they spill to above the line.
 */
export default function HomeTimeline({ weddings, today }: { weddings: TimelineWedding[]; today: string }) {
  const t = useTranslations('Overview')
  const locale = useLocale() as Locale
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(900)
  const [offset, setOffset] = useState(0)

  useLayoutEffect(() => {
    if (!ref.current) return
    setWidth(ref.current.clientWidth)
  }, [])
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const [ty, tm] = today.split('-').map(Number)
  const start = monthStart(ty, tm - 1 + offset)
  const end = monthStart(ty, tm - 1 + offset + MONTHS)
  const startDate = new Date(start)
  const lastMonth = new Date(end - 86_400_000)
  const fmtMonth = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const fmtMonthYear = new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric', timeZone: 'UTC' })
  const fmtDay = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' })

  const labelW = width < 560 ? 104 : 136
  const pad = 8
  const inner = Math.max(width - pad * 2, 100)
  const xOf = (ms: number) => pad + ((ms - start) / (end - start)) * inner

  const { placed, rowsAbove, rowsBelow } = useMemo(() => {
    const inRange = weddings
      .filter((w) => utc(w.date) >= start && utc(w.date) < end)
      .sort((a, b) => a.date.localeCompare(b.date))
    const out: Placed[] = []
    const fits = (side: 'below' | 'above', row: number, x: number, left: number) => {
      for (const p of out) {
        if (p.side !== side) continue
        if (p.row === row && left < p.left + labelW + LABEL_GAP && p.left < left + labelW + LABEL_GAP) return false
        // My leader must not cross a label in a row nearer the line; an earlier leader must not cross my label.
        if (p.row < row && x > p.left - 4 && x < p.left + labelW + 4) return false
        if (p.row > row && p.x > left - 4 && p.x < left + labelW + 4) return false
      }
      return true
    }
    // Right to left, labels hang to the right of their leader: an item whose label would bump into the one on its right
    // simply takes a longer leader, so leaders never cross a label (a staircase). Rows are reused when there is room.
    const MAX_TRY = 10
    for (const w of [...inRange].reverse()) {
      const x = xOf(utc(w.date))
      const alignRight = x > width - labelW
      const left = alignRight ? x - labelW + 2 : x - 2
      let chosen: { side: 'below' | 'above'; row: number } | null = null
      for (let r = 0; r < MAX_ROWS && !chosen; r++) if (fits('below', r, x, left)) chosen = { side: 'below', row: r }
      for (let r = 0; r < MAX_ROWS && !chosen; r++) if (fits('above', r, x, left)) chosen = { side: 'above', row: r }
      // Truly crowded: keep adding rows below rather than hiding a wedding.
      for (let r = MAX_ROWS; r < MAX_TRY && !chosen; r++) if (fits('below', r, x, left)) chosen = { side: 'below', row: r }
      if (!chosen) {
        const deepest = out.filter((p) => p.side === 'below').reduce((n, p) => Math.max(n, p.row), MAX_TRY - 1)
        chosen = { side: 'below', row: deepest + 1 }
      }
      out.push({ w, x, left, alignRight, ...chosen })
    }
    const below = out.filter((p) => p.side === 'below')
    const above = out.filter((p) => p.side === 'above')
    return {
      placed: out,
      rowsBelow: below.length ? Math.max(...below.map((p) => p.row)) + 1 : 0,
      rowsAbove: above.length ? Math.max(...above.map((p) => p.row)) + 1 : 0,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weddings, start, end, width, labelW])

  const MONTH_BAND = 18
  const aboveH = rowsAbove ? rowsAbove * ROW_H + 8 : 0
  const lineY = aboveH + MONTH_BAND + 8
  const belowH = rowsBelow ? rowsBelow * ROW_H + 10 : 34
  const height = lineY + 8 + belowH

  const ticks = Array.from({ length: MONTHS }, (_, i) => {
    const d = new Date(monthStart(ty, tm - 1 + offset + i))
    // On a phone only every other month is named (the ticks stay), so the names never run into each other.
    const named = inner >= 560 || i % 2 === 0
    return { ms: d.getTime(), label: !named ? '' : d.getUTCMonth() === 0 || i === 0 ? fmtMonthYear.format(d) : fmtMonth.format(d), key: d.toISOString() }
  })
  const todayMs = utc(today)
  const showToday = todayMs >= start && todayMs < end

  return (
    <div>
      <div className="mb-1 flex items-center gap-1">
        <button type="button" onClick={() => setOffset((o) => o - 6)} aria-label={t('timelineEarlier')} className="flex h-7 w-7 items-center justify-center rounded-full text-sm text-gray-600 hover:bg-gray-100">←</button>
        <p className="min-w-40 text-center text-xs text-gray-500">{fmtMonthYear.format(startDate)} – {fmtMonthYear.format(lastMonth)}</p>
        <button type="button" onClick={() => setOffset((o) => o + 6)} aria-label={t('timelineLater')} className="flex h-7 w-7 items-center justify-center rounded-full text-sm text-gray-600 hover:bg-gray-100">→</button>
        {offset !== 0 && (
          <button type="button" onClick={() => setOffset(0)} className="ml-1 rounded-full px-2.5 py-1 text-xs text-gray-500 hover:text-gray-800">{t('timelineToday')}</button>
        )}
      </div>
      <div ref={ref} className="relative w-full" style={{ height }}>
        {/* the line */}
        <div className="absolute left-2 right-2 border-t-2 border-brand-100" style={{ top: lineY }} />
        {/* month ticks, small and grey so they never read as a wedding */}
        {ticks.map((m) => (
          <div key={m.key} className="absolute" style={{ left: xOf(m.ms), top: lineY - MONTH_BAND - 2 }}>
            <span className="block whitespace-nowrap pl-1 text-[10px] uppercase leading-none tracking-wide text-gray-400">{m.label}</span>
            <span className="absolute left-0 block w-px bg-gray-300" style={{ top: MONTH_BAND - 2, height: 10 }} />
          </div>
        ))}
        {showToday && (
          <span title={t('timelineToday')} className="absolute block h-3 w-px bg-brand-400" style={{ left: xOf(todayMs), top: lineY - 5 }} />
        )}
        {placed.map((p) => {
          const below = p.side === 'below'
          const labelTop = below ? lineY + 14 + p.row * ROW_H : lineY - MONTH_BAND - 6 - p.row * ROW_H - 34
          const leaderTop = below ? lineY : labelTop + 34
          const leaderH = below ? labelTop - lineY : lineY - (labelTop + 34)
          return (
            <div key={p.w.id}>
              <span className="absolute block w-px bg-brand-300" style={{ left: p.x, top: leaderTop, height: Math.max(leaderH, 0) }} />
              <Link
                href={`/planner/projects/${p.w.id}`}
                aria-label={p.w.title}
                className="absolute z-10 block h-3 w-3 rounded-full border-2 border-white bg-brand-500 shadow-sm hover:bg-brand-700"
                style={{ left: p.x - 6, top: lineY - 6 }}
              />
              <Link
                href={`/planner/projects/${p.w.id}`}
                className={`absolute block rounded-md px-1.5 py-0.5 leading-tight hover:bg-brand-50 ${p.alignRight ? 'text-right' : 'text-left'}`}
                style={{ left: p.left, top: labelTop, width: labelW, height: 34 }}
              >
                <span className="block truncate font-serif text-[13px] font-semibold text-gray-900">{p.w.title}</span>
                <span className="block text-[11px] text-gray-500">{fmtDay.format(new Date(utc(p.w.date)))}</span>
              </Link>
            </div>
          )
        })}
        {placed.length === 0 && <p className="absolute inset-x-0 text-center text-sm text-gray-400" style={{ top: lineY + 14 }}>{t('timelineEmpty')}</p>}
      </div>
    </div>
  )
}
