'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TEXT, fill, type Lang } from '@/lib/rsvpText'
import type { PublicContent, PublicEvent } from '@/lib/rsvpContent'
import type { DayOfPayload } from '@/lib/dayOfServer'
import { clockLabel, minutesIntoDay, zonedNow } from '@/lib/dayOf'
import { tableName, type ChairView } from '@/lib/seatFinder'
import RsvpHero from '@/components/rsvp/RsvpHero'
import DaySchedule from '@/components/rsvp/DaySchedule'
import { RoomMiniMap, TableDrawing } from '@/components/rsvp/TableDrawing'
import { findSeat, refreshDayOf, type SeatResult } from './actions'

const TICK_MS = 15_000
const POLL_MS = 60_000

const field = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20'
const primary = 'w-full rounded-lg bg-brand-600 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-50'
const secondary = 'w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-700 hover:bg-gray-50'

function localeOf(lang: Lang) {
  return lang === 'en' ? 'en-GB' : lang === 'fr' ? 'fr-FR' : 'es-ES'
}
function longDay(iso: string, lang: Lang): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(localeOf(lang), { weekday: 'long', day: 'numeric', month: 'long' })
}

type Props = {
  token: string
  initialLang: Lang
  coupleNames: string | null
  venueName: string | null
  contents: Record<Lang, PublicContent>
  /** That day's day-by-day entries, in each language. */
  dayEvents: Record<Lang, PublicEvent[]>
  /** The typed "The big day" lines, used on the wedding day only when no timetable item is ticked for guests. */
  fallbackLines: Record<Lang, string[]>
  initial: DayOfPayload
  /** Planner preview at a chosen moment: the page's clock runs from there. */
  simulated: boolean
  preview: boolean
}

/** The RSVP link on an event day: that day's info, the live schedule and, on the wedding day, the seat finder. */
export default function DayOfView({ token, initialLang, coupleNames, venueName, contents, dayEvents, fallbackLines, initial, simulated, preview }: Props) {
  const [lang, setLang] = useState<Lang>(initialLang)
  const t = TEXT[lang]
  const content = contents[lang]
  const [payload, setPayload] = useState<DayOfPayload>(initial)

  // The page's clock: the server's time (or the planner's chosen moment) carried forward, so a phone set wrong cannot
  // show the wrong item.
  const offset = useRef<number | null>(null)
  const [nowMs, setNowMs] = useState<number>(initial.serverNow)
  useEffect(() => {
    offset.current = initial.serverNow - Date.now()
    const tick = () => setNowMs(Date.now() + (offset.current ?? 0))
    tick()
    const id = setInterval(tick, TICK_MS)
    return () => clearInterval(id)
  }, [initial.serverNow])
  const nowMin = minutesIntoDay(payload.date, zonedNow(payload.tz, nowMs))

  const refresh = useCallback(async () => {
    try {
      const r = await refreshDayOf(token, simulated ? Date.now() + (offset.current ?? 0) : null)
      if (r.state === 'active') setPayload(r.payload)
      else if (r.state === 'inactive' && !simulated) window.location.reload()
    } catch {
      // Offline for a moment: keep what we have.
    }
  }, [token, simulated])
  useEffect(() => {
    const id = setInterval(() => document.visibilityState === 'visible' && void refresh(), POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  const items = useMemo(() => payload.items.map((i) => ({ id: i.id, start: i.start, end: i.end, moved: i.moved, title: i.titles[lang], side: i.side })), [payload.items, lang])
  const allDone = items.length > 0 && items.every((i) => i.end <= nowMin)
  const events = dayEvents[lang]
  const lines = payload.isWeddingDay && items.length === 0 ? fallbackLines[lang] : []
  const scheduleTitle = payload.isWeddingDay ? content.schedule?.title ?? t.weddingDayTitle : t.dayScheduleTitle
  const title = coupleNames?.trim() || venueName || t.invited
  const subtitle = [coupleNames?.trim() ? venueName : null, longDay(payload.date, lang)].filter(Boolean).join(' · ')

  return (
    <article className="overflow-hidden bg-white shadow-lg sm:rounded-3xl">
      <RsvpHero
        coverUrl={content.coverUrl}
        coverView={content.coverView}
        coverMobileView={content.coverMobileView}
        eyebrow={t.dayTodayLabel}
        title={title}
        subtitle={subtitle}
        lang={lang}
        onLang={setLang}
        languageLabel={t.language}
      />
      <div className="space-y-8 px-5 pb-10 pt-8 sm:px-10 lg:px-16">
        {preview && (
          <p className="mx-auto w-full max-w-2xl rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900" role="note">
            Planner preview of the day view{simulated ? ` at ${clockLabel(nowMin)} (the clock runs from the moment you chose)` : ''}. Guests see this on the day.
          </p>
        )}

        {(items.length > 0 || lines.length > 0 || content.venueMapUrl) && (
          <section className="mx-auto w-full max-w-xl space-y-4 rounded-2xl bg-brand-50/60 px-4 py-7 sm:px-6">
            <h2 className="text-center text-2xl font-medium text-gray-900">{scheduleTitle}</h2>
            <div className="mx-auto h-px w-12 bg-brand-300" />
            {items.length > 0 && (
              <DaySchedule items={items} nowMin={nowMin} labels={{ now: t.dayNow, next: t.dayNext, done: t.dayDone, newTime: t.dayNewTime }} />
            )}
            {lines.length > 0 && (
              <ul className="space-y-1.5 text-center text-sm text-gray-800">
                {lines.map((l, i) => <li key={i}>{l}</li>)}
              </ul>
            )}
            {allDone && <p className="text-center font-serif text-lg text-brand-900">{t.dayAllDone}</p>}
            {content.venueMapUrl && (
              <div className="text-center">
                <a href={content.venueMapUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-block rounded-full border border-brand-300 bg-white px-4 py-1.5 text-sm text-brand-800 transition-colors hover:bg-brand-50">
                  {t.openMap} ↗
                </a>
              </div>
            )}
          </section>
        )}

        {payload.isWeddingDay && payload.seatFinderFrom !== null && (
          <SeatFinder token={token} lang={lang} nowMin={nowMin} from={payload.seatFinderFrom} simulateAt={simulated ? () => Date.now() + (offset.current ?? 0) : null} />
        )}

        {events.length > 0 && (
          <section className="mx-auto w-full max-w-2xl space-y-2">
            <h2 className="text-center text-3xl font-medium text-gray-900">{t.dayInfoTitle}</h2>
            <div className="mx-auto h-px w-12 bg-brand-300" />
            <ol className="pt-3">
              {events.map((e) => (
                <li key={e.id} className="space-y-1 border-t border-gray-200 py-5 text-left first:border-t-0">
                  {(e.startsAt || e.endsAt) && (
                    <p className="text-sm text-gray-600">{e.startsAt && e.endsAt ? `${e.startsAt} – ${e.endsAt}` : e.startsAt ? `${t.fromTime} ${e.startsAt}` : `${t.untilTime} ${e.endsAt}`}</p>
                  )}
                  <h3 className="font-serif text-2xl leading-tight text-gray-900">{e.title}</h3>
                  {e.location && <p className="text-sm text-gray-600">{e.location}</p>}
                  {e.description && <p className="whitespace-pre-line pt-1 text-sm leading-relaxed text-gray-700">{e.description}</p>}
                  {e.tag && <p className="pt-1 text-[11px] font-medium uppercase tracking-wide text-gray-500">{e.tag}</p>}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </article>
  )
}

function SeatFinder({ token, lang, nowMin, from, simulateAt }: { token: string; lang: Lang; nowMin: number; from: number; simulateAt: (() => number) | null }) {
  const t = TEXT[lang]
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<SeatResult | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const locked = nowMin < from

  const run = async (typed: string) => {
    if (!typed.trim() || busy) return
    setBusy(true)
    setSelected(null)
    try {
      setResult(await findSeat(token, typed, simulateAt ? simulateAt() : null))
    } catch {
      setResult({ state: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const message = (r: SeatResult | null): string | null => {
    switch (r?.state) {
      case 'none': return t.seatNoMatch
      case 'ambiguous': return t.ambiguous
      case 'not_seated': return t.seatNotSeated
      case 'locked': return fill(t.seatLocked, { time: clockLabel(from) })
      case 'closed': return t.seatClosed
      case 'rate_limited': return t.rateLimited
      case 'error': return t.generalError
      default: return null
    }
  }

  return (
    <section className={`mx-auto w-full space-y-4 ${result?.state === 'found' ? 'max-w-4xl' : 'max-w-xl'}`}>
      <h2 className="text-center text-3xl font-medium text-gray-900">{t.seatTitle}</h2>
      <div className="mx-auto h-px w-12 bg-brand-300" />

      {locked ? (
        <p className="rounded-2xl bg-gray-50 px-5 py-6 text-center text-sm text-gray-700">{fill(t.seatLocked, { time: clockLabel(from) })}</p>
      ) : result?.state === 'found' ? (
        <div className="space-y-6">
          {result.seats.map((s) => {
            const tName = tableName(s.table, t.seatTable)
            const mine = s.table.chairs.find((c) => c.id === s.mineChairId)
            const pick = (c: ChairView) => setSelected((x) => (x === c.id ? null : c.id))
            const picked = s.table.chairs.find((c) => c.id === selected) ?? null
            const showMap = !!s.map && s.map.tables.length > 1
            return (
              <div key={s.table.id} className="space-y-5">
                <div className="space-y-1 text-center">
                  <p className="text-xs uppercase tracking-[0.2em] text-brand-700">{t.seatYouAt}</p>
                  <p className="font-serif text-4xl text-gray-900">{tName}</p>
                  <p className="text-sm text-gray-600">
                    {mine ? fill(t.seatNumber, { n: String(mine.n) }) : ''}
                    {s.table.roomName ? ` · ${s.table.roomName}` : ''}
                  </p>
                </div>

                {/* The table and the room side by side on wider screens, one above the other on a phone. */}
                <div className={`grid items-start gap-4 ${showMap ? 'md:grid-cols-2' : ''}`}>
                  <figure className="space-y-2 rounded-2xl border border-gray-100 bg-white p-4">
                    <TableDrawing table={s.table} label={s.table.label ?? String(s.table.number)} eyebrow={s.table.label ? undefined : t.seatTable.replace('{n}', '').trim()} youLabel={t.seatYou.charAt(0).toUpperCase() + t.seatYou.slice(1)} mineId={s.mineChairId} selectedId={selected} onPick={pick} ariaLabel={`${tName}, ${result.displayName}`} />
                    <figcaption className="min-h-5 text-center text-sm text-gray-700" aria-live="polite">
                      {picked ? (
                        <>
                          <span className="font-medium">{fill(t.seatNumber, { n: String(picked.n) })}</span>
                          {' · '}
                          {picked.guestName ?? t.seatEmpty}
                          {picked.id === s.mineChairId ? ` (${t.seatYou})` : ''}
                        </>
                      ) : null}
                    </figcaption>
                  </figure>
                  {showMap && (
                    <figure className="space-y-2 rounded-2xl border border-gray-100 bg-white p-4">
                      <figcaption className="text-center text-xs font-medium uppercase tracking-wide text-gray-500">{t.seatWhere}</figcaption>
                      <RoomMiniMap map={s.map!} highlightId={s.table.id} ariaLabel={`${t.seatWhere}: ${tName}`} />
                    </figure>
                  )}
                </div>

                <div className="space-y-1.5">
                  <p className="text-center text-xs font-medium uppercase tracking-wide text-gray-500">{t.seatAtTable}</p>
                  <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                    {s.table.chairs.map((c) => {
                      const isMine = c.id === s.mineChairId
                      return (
                        <li key={c.id}>
                          <button
                            type="button"
                            onClick={() => pick(c)}
                            aria-pressed={selected === c.id}
                            className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm transition-colors ${selected === c.id ? 'border-brand-400 bg-brand-50' : 'border-gray-100 bg-white hover:bg-gray-50'}`}
                          >
                            <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${isMine ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-700'}`}>{c.n}</span>
                            <span className={c.guestName ? (isMine ? 'font-medium text-gray-900' : 'text-gray-800') : 'text-gray-400'}>
                              {c.guestName ?? t.seatEmpty}
                              {isMine ? ` (${t.seatYou})` : ''}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            )
          })}
          <div className="mx-auto max-w-xs">
            <button type="button" onClick={() => void run(result.displayName)} disabled={busy} className={secondary}>{busy ? t.seatSearching : t.seatRefresh}</button>
          </div>
        </div>
      ) : result?.state === 'choose' ? (
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray-900">{t.seatChoose}</p>
          {result.names.map((n) => (
            <button key={n} type="button" disabled={busy} onClick={() => void run(n)} className={secondary}>{n}</button>
          ))}
          <button type="button" onClick={() => setResult(null)} className={secondary}>{t.back}</button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); void run(name) }} className="space-y-3">
          {message(result) && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">{message(result)}</p>}
          <div className="space-y-1">
            <label htmlFor="seat-name" className="block text-sm font-medium text-gray-900">{t.seatNameLabel}</label>
            <input id="seat-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" className={field} />
          </div>
          <button type="submit" disabled={busy || !name.trim()} className={primary}>{busy ? t.seatSearching : t.seatFind}</button>
        </form>
      )}
    </section>
  )
}
