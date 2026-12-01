/** Server only: reads with the service-role client passed in. Never import from a client component. */
import type { SupabaseClient } from '@supabase/supabase-js'
import { LANGS, type Lang } from './rsvpText'
import { pickText } from './rsvpTranslations'
import { activeDayOf, applyShifts, dayOfDates, parseClock, zonedNow, DEFAULT_TIMEZONE, type DayOfMode } from './dayOf'

/** One schedule line guests see on the day: times already include the live changes. */
export type DayOfItem = {
  id: string
  start: number
  end: number
  /** Minutes this item moved from the plan (0 = on time). */
  moved: number
  titles: Record<Lang, string>
  /** Transport (buses…): shown beside the main item it overlaps, never as the current item (migration 081). */
  side: boolean
}

export type DayOfPayload = {
  /** The event day being shown (YYYY-MM-DD). */
  date: string
  isWeddingDay: boolean
  tz: string
  items: DayOfItem[]
  /** Seat finder opens at this minute of the wedding day; null = no seat finder today. */
  seatFinderFrom: number | null
  /** Server clock when this was built, so the page can correct a phone whose clock is off. */
  serverNow: number
}

type Cfg = { project_id: string; day_of_mode: DayOfMode | null; seat_finder_from: string | null }

type BlockRow = {
  id: string
  day_id: string
  title: string
  start_min: number
  end_min: number
  guest_visible: boolean
  guest_title: string | null
  guest_translations: unknown
  is_transport: boolean
}

/** The project's venue time zone (projects without a venue use Madrid). */
export async function projectTimezone(db: SupabaseClient, projectId: string): Promise<string> {
  const { data } = await db.from('projects').select('venues(timezone)').eq('id', projectId).maybeSingle()
  const tz = (data?.venues as unknown as { timezone: string | null } | null)?.timezone
  return tz || DEFAULT_TIMEZONE
}

/** The text guests see for a timetable item, before translation. */
export function guestText(b: { title: string; guest_title: string | null }): string {
  return b.guest_title?.trim() || b.title
}

/**
 * What the link shows on an event day, or null when today (in the venue's zone) is not one. Read with the service-role
 * client by the public page, so it returns only guest-facing fields: never vendors, people, notes or team-only blocks.
 */
export async function loadDayOf(admin: SupabaseClient, cfg: Cfg, eventDate: string | null, tz: string, nowMs: number): Promise<DayOfPayload | null> {
  const mode: DayOfMode = cfg.day_of_mode ?? 'wedding'
  if (mode === 'off') return null
  const { data: dayRows } = await admin.from('project_days').select('id, day_date').eq('project_id', cfg.project_id)
  const days = (dayRows ?? []) as { id: string; day_date: string | null }[]
  const active = activeDayOf(dayOfDates(mode, eventDate, days.map((d) => d.day_date)), zonedNow(tz, nowMs))
  if (!active) return null

  const dayIds = days.filter((d) => d.day_date === active.date).map((d) => d.id)
  let items: DayOfItem[] = []
  if (dayIds.length > 0) {
    const [blocksRes, shiftsRes] = await Promise.all([
      admin.from('timetable_blocks').select('id, day_id, title, start_min, end_min, guest_visible, guest_title, guest_translations, is_transport').in('day_id', dayIds),
      admin.from('timetable_shifts').select('day_id, from_min, minutes, extend, anchor_block_id').in('day_id', dayIds),
    ])
    const blocks = (blocksRes.data ?? []) as BlockRow[]
    const shifts = (shiftsRes.data ?? []) as { day_id: string; from_min: number; minutes: number; extend: boolean; anchor_block_id: string | null }[]
    // Shifts move every block of their own day; guests only ever see the ticked ones.
    for (const dayId of dayIds) {
      const shifted = applyShifts(blocks.filter((b) => b.day_id === dayId), shifts.filter((s) => s.day_id === dayId))
      for (const b of shifted) {
        if (!b.guest_visible) continue
        const text = guestText(b)
        items.push({
          id: b.id,
          start: b.start_min,
          end: b.end_min,
          moved: b.moved,
          side: b.is_transport,
          titles: Object.fromEntries(LANGS.map((l) => [l, pickText(b.guest_translations, l, 'title', text)?.trim() || text])) as Record<Lang, string>,
        })
      }
    }
    items = items.sort((a, b) => a.start - b.start || a.end - b.end)
  }

  const isWeddingDay = !!eventDate && active.date === eventDate
  return {
    date: active.date,
    isWeddingDay,
    tz,
    items,
    seatFinderFrom: isWeddingDay ? parseClock(cfg.seat_finder_from) : null,
    serverNow: nowMs,
  }
}
