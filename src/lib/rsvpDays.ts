import type { DbGuestDayAnswer, DbRsvpDay } from '@/types/db'

/**
 * Events guests answer the RSVP for (migration 107). The main event's answer is the guest's own rsvp_status
 * (attending / declined / maybe); every other event is a Yes / No in guest_day_answers.
 * With no extra events the RSVP asks one question, exactly as before.
 */

/** The extra events (not the main one), in order. Empty = per-event answers are off. */
export function extraDays(days: DbRsvpDay[]): DbRsvpDay[] {
  return days.filter((d) => !d.is_main).sort((a, b) => a.position - b.position)
}

/** All events in order, or none when there is no extra event (then the main one alone adds nothing). */
export function activeDays(days: DbRsvpDay[]): DbRsvpDay[] {
  return extraDays(days).length === 0 ? [] : [...days].sort((a, b) => a.position - b.position)
}

/** guest id → event id → Yes (true) / No (false). A missing entry = no answer yet. */
export type DayAnswerMap = Record<string, Record<string, boolean>>

export function answerMap(rows: Pick<DbGuestDayAnswer, 'guest_id' | 'day_id' | 'attending'>[]): DayAnswerMap {
  const out: DayAnswerMap = {}
  for (const r of rows) (out[r.guest_id] ??= {})[r.day_id] = r.attending
  return out
}

/** Migration 108: guest id → the extra events they are NOT invited to. */
export type ExclusionMap = Record<string, Set<string>>

export function exclusionMap(rows: { guest_id: string; day_id: string }[]): ExclusionMap {
  const out: ExclusionMap = {}
  for (const r of rows) (out[r.guest_id] ??= new Set()).add(r.day_id)
  return out
}

export const isInvited = (ex: ExclusionMap, guestId: string, dayId: string) => !ex[guestId]?.has(dayId)

/**
 * Yes / No / no answer / not invited counts for one extra event, over the guests given (callers leave out rejected
 * guests). Guests not invited to it are counted apart, never as "no answer".
 */
export function dayCounts(dayId: string, guestIds: string[], answers: DayAnswerMap, ex: ExclusionMap = {}): { yes: number; no: number; pending: number; out: number } {
  let yes = 0
  let no = 0
  let out = 0
  for (const id of guestIds) {
    if (!isInvited(ex, id, dayId)) {
      out++
      continue
    }
    const a = answers[id]?.[dayId]
    if (a === true) yes++
    else if (a === false) no++
  }
  return { yes, no, out, pending: guestIds.length - yes - no - out }
}
