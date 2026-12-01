'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { INTL_TAG, type Locale } from '@/i18n/config'
import { supabase } from '@/lib/supabase/client'
import { applyShifts, checkShift, clockLabel, minutesIntoDay, netShift, zonedNow } from '@/lib/dayOf'
import { rsvpPath } from '@/lib/rsvp'
import type { RawCatalog, RawObject, RawRoom } from '@/lib/seatFinder'
import type { DbProjectDay, DbTimetableBlock, DbTimetableShift } from '@/types/db'
import DaySchedule, { type DayScheduleItem } from '@/components/rsvp/DaySchedule'
import { addShift, removeShift, type ShiftResult } from './actions'
import LiveSeats from './LiveSeats'

const TICK_MS = 15_000
const POLL_MS = 30_000
const STEPS = [-10, -5, 5, 10, 15, 30]

const chip = 'rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-40'

type Props = {
  projectId: string
  canEdit: boolean
  timezone: string
  /** The public RSVP link's token, when the link is on. */
  rsvpToken: string | null
  /** Days with a date only. */
  days: DbProjectDay[]
  initialBlocks: DbTimetableBlock[]
  initialShifts: DbTimetableShift[]
  guests: { id: string; name: string; rsvp_status: string | null }[]
  initialAssignments: { guest_id: string; layout_object_id: string }[]
  objects: RawObject[]
  catalog: RawCatalog
  rooms: RawRoom[]
  serverNow: number
}

/** Which day to open: the one being lived now (until 06:00 the next morning), else the next one, else the first. */
function pickDay(days: DbProjectDay[], now: { date: string; min: number }): string | null {
  const live = days.find((d) => {
    const m = minutesIntoDay(d.day_date!, now)
    return m >= 0 && m < 1800
  })
  return live?.id ?? days.find((d) => d.day_date! >= now.date)?.id ?? days[0]?.id ?? null
}

export default function LiveApp(p: Props) {
  const t = useTranslations('DayOf')
  const locale = useLocale() as Locale
  const [blocks, setBlocks] = useState(p.initialBlocks)
  const [shifts, setShifts] = useState(p.initialShifts)
  const offset = useRef(0)
  const [nowMs, setNowMs] = useState(p.serverNow)
  const [dayId, setDayId] = useState<string | null>(() => pickDay(p.days, zonedNow(p.timezone, p.serverNow)))
  const [showTeam, setShowTeam] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    offset.current = p.serverNow - Date.now()
    const tick = () => setNowMs(Date.now() + offset.current)
    const id = setInterval(tick, TICK_MS)
    return () => clearInterval(id)
  }, [p.serverNow])

  // Other planners may change times too: re-read every half minute while the page is on screen.
  const reload = useCallback(async () => {
    const [b, s] = await Promise.all([
      supabase.from('timetable_blocks').select('*').eq('project_id', p.projectId),
      supabase.from('timetable_shifts').select('*').eq('project_id', p.projectId).order('created_at'),
    ])
    if (!b.error && b.data) setBlocks(b.data as DbTimetableBlock[])
    if (!s.error && s.data) setShifts(s.data as DbTimetableShift[])
  }, [p.projectId])
  useEffect(() => {
    const id = setInterval(() => document.visibilityState === 'visible' && void reload(), POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && void reload()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [reload])

  const day = p.days.find((d) => d.id === dayId) ?? null
  const now = zonedNow(p.timezone, nowMs)
  const into = day ? minutesIntoDay(day.day_date!, now) : null
  const isToday = into !== null && into >= 0 && into < 1800
  const nowMin = isToday ? into : null

  const dayBlocks = useMemo(() => blocks.filter((b) => b.day_id === dayId), [blocks, dayId])
  const dayShifts = useMemo(() => shifts.filter((s) => s.day_id === dayId), [shifts, dayId])
  const effective = useMemo(() => applyShifts(dayBlocks, dayShifts), [dayBlocks, dayShifts])
  const guestCount = dayBlocks.filter((b) => b.guest_visible).length
  const items: DayScheduleItem[] = effective
    .filter((b) => b.guest_visible || showTeam)
    .sort((a, b) => a.start_min - b.start_min || a.end_min - b.end_min)
    .map((b) => ({ id: b.id, start: b.start_min, end: b.end_min, moved: b.moved, title: b.guest_visible ? b.guest_title?.trim() || b.title : b.title, teamOnly: !b.guest_visible }))
  const checkBlocks = dayBlocks.map((b) => ({ ...b, title: b.guest_title?.trim() || b.title }))
  const net = netShift(dayShifts)

  const reasonText = (r: Extract<ShiftResult, { ok: false }>) => {
    switch (r.reason) {
      case 'overlap': return t('shiftOverlap', { title: r.clashWith ?? '' })
      case 'too_short': return t('shiftTooShort', { title: r.clashWith ?? '' })
      case 'limit': return t('shiftLimit')
      case 'before_midnight': return t('shiftBeforeMidnight')
      default: return r.message ?? t('somethingWrong')
    }
  }

  const shift = async (blockId: string, minutes: number | 'finish') => {
    if (!dayId || busy) return
    setBusy(true)
    setError(null)
    try {
      const r = await addShift(p.projectId, dayId, blockId, minutes)
      if (r.ok) setShifts((s) => [...s, r.shift])
      else setError(reasonText(r))
      void reload()
    } catch {
      setError(t('somethingWrong'))
    } finally {
      setBusy(false)
    }
  }

  const undo = async (id: string) => {
    if (!dayId || busy) return
    setBusy(true)
    setError(null)
    try {
      const r = await removeShift(p.projectId, dayId, id)
      if (r.ok) setShifts((s) => s.filter((x) => x.id !== id))
      else setError(r.message)
    } finally {
      setBusy(false)
    }
  }

  const dayLabel = (d: DbProjectDay) => `${d.label} · ${new Date(`${d.day_date}T12:00:00`).toLocaleDateString(INTL_TAG[locale], { weekday: 'short', day: 'numeric', month: 'short' })}`
  const previewAt = day ? `${day.day_date}T${clockLabel(isToday && nowMin !== null && nowMin < 1440 ? nowMin : 16 * 60)}` : null

  if (p.days.length === 0) return <p className="rounded-xl border border-dashed border-gray-300 bg-white p-6 text-center text-sm text-gray-600">{t('noDays')}</p>

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {p.days.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => { setDayId(d.id); setSelected(null); setError(null) }}
            aria-pressed={d.id === dayId}
            className={`rounded-full border px-3 py-1 text-sm ${d.id === dayId ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            {dayLabel(d)}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-gray-50 px-3 py-2 text-sm">
        <span className="font-medium text-gray-900">{isToday && nowMin !== null ? t('nowLabel', { time: clockLabel(nowMin) }) : t('notToday')}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs ${net === 0 ? 'bg-white text-gray-600' : 'bg-brand-100 text-brand-800'}`}>
          {net === 0 ? t('onTime') : t('running', { minutes: `${net > 0 ? '+' : ''}${net}` })}
        </span>
        <span className="w-full text-[11px] text-gray-400">{t('timezoneNote', { tz: p.timezone })}</span>
      </div>

      {p.rsvpToken && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <a href={rsvpPath(p.rsvpToken)} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline underline-offset-2">{t('openGuestView')} ↗</a>
          {previewAt && (
            <a href={`${rsvpPath(p.rsvpToken)}?preview=1&at=${previewAt}`} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline underline-offset-2">{t('previewNow')} ↗</a>
          )}
        </p>
      )}

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-xs text-gray-600">
            <input type="checkbox" checked={showTeam} onChange={(e) => setShowTeam(e.target.checked)} />
            {t('showTeamItems')}
          </label>
        </div>
        {guestCount === 0 && !showTeam ? (
          <p className="text-sm text-gray-500">{t('noGuestItems')}</p>
        ) : (
          <DaySchedule
            dense
            items={items}
            nowMin={nowMin}
            labels={{ now: t('liveNow'), next: t('liveNext'), done: t('liveDone'), newTime: t('liveMoved') }}
            controls={
              p.canEdit
                ? (item, st) =>
                    st.done ? null : selected === item.id || st.current ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {STEPS.map((m) => {
                          const ok = checkShift(checkBlocks, dayShifts, item.id, m, nowMin).ok
                          return (
                            <button key={m} type="button" disabled={busy || !ok} onClick={() => void shift(item.id, m)} className={chip}>
                              {m > 0 ? '+' : ''}{m}
                            </button>
                          )
                        })}
                        {item.moved !== 0 && !st.running && (
                          // Undo this item's delay (or advance): it and everything after it go back to their planned time,
                          // and the item before is cut short if needed.
                          <button
                            type="button"
                            disabled={busy || !checkShift(checkBlocks, dayShifts, item.id, -item.moved, nowMin).ok}
                            onClick={() => void shift(item.id, -item.moved)}
                            className={chip + ' border-brand-300 text-brand-800'}
                          >
                            {t('backOnTime')}
                          </button>
                        )}
                        {st.running && (
                          <button type="button" disabled={busy} onClick={() => void shift(item.id, 'finish')} className={chip + ' border-brand-300 text-brand-800'}>
                            {t('finishedNow')}
                          </button>
                        )}
                      </div>
                    ) : (
                      <button type="button" onClick={() => setSelected(item.id)} className="text-[11px] text-gray-400 underline underline-offset-2 hover:text-gray-700">
                        {t('adjust')}
                      </button>
                    )
                : undefined
            }
          />
        )}
        {p.canEdit && <p className="text-[11px] text-gray-400">{t('shiftHelp')}</p>}
      </section>

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-gray-900">{t('shiftsTitle')}</h2>
        {dayShifts.length === 0 ? (
          <p className="text-sm text-gray-500">{t('noShifts')}</p>
        ) : (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
            {[...dayShifts].reverse().map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  <span className="text-gray-900">{s.label}</span>{' '}
                  <span className="font-medium text-brand-700">{s.minutes > 0 ? '+' : ''}{s.minutes} min</span>
                  {s.extend && <span className="ml-1 text-xs text-gray-400">({t('shiftRunning')})</span>}
                  <span className="ml-2 text-xs text-gray-400">{new Date(s.created_at).toLocaleTimeString(INTL_TAG[locale], { timeZone: p.timezone, hour: '2-digit', minute: '2-digit' })}</span>
                </span>
                {p.canEdit && <button type="button" disabled={busy} onClick={() => void undo(s.id)} className={chip}>{t('undo')}</button>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <LiveSeats
        canEdit={p.canEdit}
        guests={p.guests}
        initialAssignments={p.initialAssignments}
        objects={p.objects}
        catalog={p.catalog}
        rooms={p.rooms}
        projectId={p.projectId}
      />
    </div>
  )
}
