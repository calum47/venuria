/**
 * "Day of" helpers: the RSVP link on the event days, live time changes and the guest schedule. Pure, no I/O.
 *
 * Times are minutes from midnight of a timetable day (a party may run past midnight: 1500 = 01:00 next day).
 * "Now" is always worked out in the venue's time zone, never the phone's.
 */
import { addDays } from './projectDates'

export const DEFAULT_TIMEZONE = 'Europe/Madrid'
/** The day view stays on until this minute of the next morning (06:00), the latest a timetable block may end. */
export const DAY_WINDOW_END_MIN = 1800
export const SHIFT_LIMIT_MIN = 240
/** A running item can be shortened at most until this many minutes after its start. */
export const MIN_ITEM_MIN = 5

export type DayOfMode = 'off' | 'wedding' | 'all'

// ── Clock ────────────────────────────────────────────────────────────────────

/** The current time (epoch ms). A function so server components read the clock once, outside render logic. */
export function nowMs(): number {
  return Date.now()
}

/** True when the name is a time zone this runtime knows. */
export function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** Calendar date (YYYY-MM-DD) and minute of the day in `tz` at `nowMs`. */
export function zonedNow(tz: string, nowMs: number): { date: string; min: number } {
  const zone = isTimeZone(tz) ? tz : DEFAULT_TIMEZONE
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(nowMs))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, min: Number(get('hour')) * 60 + Number(get('minute')) }
}

/** Minutes since midnight of `date` (in the zone), e.g. 01:00 the next day = 1500. Negative before that day. */
export function minutesIntoDay(date: string, now: { date: string; min: number }): number {
  const days = Math.round((Date.parse(`${now.date}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000)
  return days * 1440 + now.min
}

/** Wall-clock time in `tz` → epoch ms. Two passes, so it is right across the spring and autumn clock changes. */
export function zonedToEpoch(tz: string, date: string, min: number): number {
  const target = Date.parse(`${date}T00:00:00Z`) + min * 60_000
  let guess = target
  for (let i = 0; i < 2; i++) {
    const z = zonedNow(tz, guess)
    const seen = Date.parse(`${z.date}T00:00:00Z`) + z.min * 60_000
    guess += target - seen
  }
  return guess
}

/** "HH:MM" from minutes; past midnight shows the clock time (01:00), not "25:00". */
export function clockLabel(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** "18:00" or "18:00:00" (a Postgres time) → minutes; null when empty or invalid. */
export function parseClock(s: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(s?.trim() ?? '')
  if (!m) return null
  const h = Number(m[1])
  const mm = Number(m[2])
  return h < 24 && mm < 60 ? h * 60 + mm : null
}

// ── Which day is "today" ─────────────────────────────────────────────────────

/** The dates on which the link shows the day view. */
export function dayOfDates(mode: DayOfMode, eventDate: string | null, dayDates: (string | null)[]): string[] {
  if (mode === 'off') return []
  const set = new Set<string>()
  if (eventDate) set.add(eventDate)
  if (mode === 'all') for (const d of dayDates) if (d) set.add(d)
  return [...set].sort()
}

/**
 * The event day being lived right now, or null. A day's view runs from its midnight until 06:00 the next morning;
 * between midnight and 06:00 the previous day wins (the party is still going).
 */
export function activeDayOf(dates: string[], now: { date: string; min: number }): { date: string; nowMin: number } | null {
  const set = new Set(dates)
  const yesterday = addDays(now.date, -1)
  if (now.min < DAY_WINDOW_END_MIN - 1440 && set.has(yesterday)) return { date: yesterday, nowMin: now.min + 1440 }
  if (set.has(now.date)) return { date: now.date, nowMin: now.min }
  return null
}

// ── Live time changes ────────────────────────────────────────────────────────

export type ShiftLike = { id?: string; from_min: number; minutes: number; extend: boolean; anchor_block_id?: string | null }
export type TimedBlock = { id: string; start_min: number; end_min: number; is_transport?: boolean }

/**
 * Transport items (vendor category "Transport…", migration 081) live beside the main schedule: guests see them alongside
 * the item they overlap (buses during the Party), and a live change to another item never moves them. A change made on a
 * transport item moves only that item.
 */
const isTransport = (b: object) => (b as { is_transport?: boolean }).is_transport === true

/**
 * Minutes a block moves. A change "from minute A" moves every block that starts at or after A; when it was made while the
 * anchor item was running (extend), the blocks starting exactly at A keep their start and only their end moves.
 */
export function blockOffsets(
  block: { id?: string; start_min: number; is_transport?: boolean },
  shifts: ShiftLike[],
  transportIds: ReadonlySet<string> = new Set(),
): { start: number; end: number } {
  let start = 0
  let end = 0
  for (const s of shifts) {
    const onTransport = !!s.anchor_block_id && transportIds.has(s.anchor_block_id)
    if (block.is_transport || onTransport) {
      // Only a change made on this very item moves it.
      if (!block.id || s.anchor_block_id !== block.id) continue
      end += s.minutes
      if (!s.extend) start += s.minutes
      continue
    }
    if (s.from_min < block.start_min) {
      start += s.minutes
      end += s.minutes
    } else if (s.from_min === block.start_min) {
      end += s.minutes
      if (!s.extend) start += s.minutes
    }
  }
  return { start, end }
}

/**
 * The same blocks with the live changes added (start/end replaced), plus how much each moved.
 * Items guests see never run into the next one: when a later item is brought forward (e.g. guests arrived late but the
 * ceremony stays on time), the item before it is cut short to end when the next one starts.
 */
export function applyShifts<B extends TimedBlock>(blocks: B[], shifts: ShiftLike[]): (B & { planned_start: number; planned_end: number; moved: number })[] {
  const transportIds = new Set(blocks.filter(isTransport).map((b) => b.id))
  const out = blocks.map((b) => {
    const o = blockOffsets(b, shifts, transportIds)
    const start = b.start_min + o.start
    const end = Math.max(start + 1, b.end_min + o.end)
    return { ...b, start_min: start, end_min: end, planned_start: b.start_min, planned_end: b.end_min, moved: o.start }
  })
  if (shifts.length === 0) return out
  const guests = out
    .filter((b) => (b as { guest_visible?: boolean }).guest_visible && !isTransport(b))
    .sort((a, b) => a.start_min - b.start_min || a.end_min - b.end_min)
  for (let i = 0; i < guests.length - 1; i++) {
    const cur = guests[i]
    const next = guests[i + 1]
    if (cur.end_min > next.start_min && next.start_min > cur.start_min) cur.end_min = next.start_min
  }
  return out
}

/** Total change for a day, e.g. for "running +20 min". Changes to transport items are left out (they move only themselves). */
export function netShift(shifts: ShiftLike[], transportIds: ReadonlySet<string> = new Set()): number {
  return shifts.filter((s) => !(s.anchor_block_id && transportIds.has(s.anchor_block_id))).reduce((a, s) => a + s.minutes, 0)
}

/** Guest items whose effective times overlap the one before. Ids of the later item of each clash. Transport items may overlap. */
export function overlapping(items: TimedBlock[]): Set<string> {
  const sorted = [...items].filter((i) => !isTransport(i)).sort((a, b) => a.start_min - b.start_min || a.end_min - b.end_min)
  const out = new Set<string>()
  let lastEnd = -Infinity
  for (const it of sorted) {
    if (it.start_min < lastEnd) out.add(it.id)
    lastEnd = Math.max(lastEnd, it.end_min)
  }
  return out
}

export type ShiftCheck =
  | { ok: true; shift: { from_min: number; minutes: number; extend: boolean } }
  | { ok: false; reason: 'zero' | 'limit' | 'too_short' | 'overlap' | 'before_midnight'; clashWith?: string }

/**
 * A new change "from block `anchor` on, by `minutes`". `nowMin` decides whether the anchor is already running (then only
 * its end moves). Bringing an item forward cuts the guest item before it short (see applyShifts). Refused when that would
 * leave any guest item shorter than MIN_ITEM_MIN, when two guest items would still overlap, or before midnight.
 */
export function checkShift<B extends TimedBlock & { guest_visible?: boolean; title?: string }>(
  blocks: B[],
  shifts: ShiftLike[],
  anchorId: string,
  minutes: number,
  nowMin: number | null,
): ShiftCheck {
  if (!Number.isFinite(minutes) || Math.round(minutes) === 0) return { ok: false, reason: 'zero' }
  const mins = Math.round(minutes)
  const anchor = blocks.find((b) => b.id === anchorId)
  if (!anchor) return { ok: false, reason: 'zero' }
  const current = applyShifts(blocks, shifts)
  const eff = current.find((b) => b.id === anchorId)!
  const extend = nowMin !== null && nowMin >= eff.start_min && nowMin < eff.end_min
  const shift = { from_min: anchor.start_min, minutes: mins, extend, anchor_block_id: anchor.id }
  // One row may hold at most ±SHIFT_LIMIT_MIN, and so may the day's total from this item.
  const same = (s: ShiftLike) => (isTransport(anchor) ? s.anchor_block_id === anchor.id : s.from_min === anchor.start_min)
  const total = shifts.filter(same).reduce((a, s) => a + s.minutes, 0) + mins
  if (Math.abs(mins) > SHIFT_LIMIT_MIN || Math.abs(total) > SHIFT_LIMIT_MIN) return { ok: false, reason: 'limit' }

  const next = applyShifts(blocks, [...shifts, shift])
  const nextAnchor = next.find((b) => b.id === anchorId)!
  if (extend && nextAnchor.end_min - nextAnchor.start_min < MIN_ITEM_MIN) return { ok: false, reason: 'too_short', clashWith: anchor.title }
  if (next.some((b) => b.start_min < 0)) return { ok: false, reason: 'before_midnight' }

  // Bringing an item forward may cut the guest item before it short, but never below MIN_ITEM_MIN, and never past its start.
  const guests = (list: typeof current) => list.filter((b) => (b as { guest_visible?: boolean }).guest_visible && !isTransport(b))
  const beforeById = new Map(guests(current).map((b) => [b.id, b]))
  for (const b of guests(next)) {
    const was = beforeById.get(b.id)
    const shortened = was && b.end_min - b.start_min < was.end_min - was.start_min && b.end_min - b.start_min < MIN_ITEM_MIN
    if (shortened) return { ok: false, reason: 'too_short', clashWith: (b as { title?: string }).title }
  }
  const before = overlapping(guests(current))
  const after = overlapping(guests(next))
  for (const id of after) {
    if (before.has(id)) continue
    const clash = next.find((b) => b.id === id)
    return { ok: false, reason: 'overlap', clashWith: (clash as { title?: string } | undefined)?.title }
  }
  return { ok: true, shift }
}

// ── Where guests are in the schedule ─────────────────────────────────────────

export type Progress = { done: Set<string>; currentId: string | null; running: boolean }

/** Items whose end has passed are done; the current one is the earliest that has not ended (running, or up next). */
export function scheduleProgress(items: TimedBlock[], nowMin: number | null): Progress {
  const sorted = [...items].sort((a, b) => a.start_min - b.start_min || a.end_min - b.end_min)
  if (nowMin === null) return { done: new Set(), currentId: null, running: false }
  const done = new Set(sorted.filter((i) => i.end_min <= nowMin).map((i) => i.id))
  const current = sorted.find((i) => !done.has(i.id)) ?? null
  return { done, currentId: current?.id ?? null, running: !!current && current.start_min <= nowMin }
}
