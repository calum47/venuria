'use server'

import { createHmac } from 'node:crypto'
import { headers } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'
import { RSVP_STATUSES, isPlausibleToken, matchGuest, normalizeName, type RsvpStatus } from '@/lib/rsvp'
import { loadDayOf, projectTimezone, type DayOfPayload } from '@/lib/dayOfServer'
import { minutesIntoDay, zonedNow } from '@/lib/dayOf'
import { plannerCanPreview } from '@/lib/rsvpPreview'
import { buildSeatIndex, type RawCatalog, type RawObject, type RawRoom, type RoomMap, type TableView } from '@/lib/seatFinder'

/**
 * Public RSVP actions. There is no session, so everything uses the service-role client and the typed name is
 * re-matched here on every call; the client never says which guest it is. rsvp_gate() checks the token, deadline and
 * lookup rate; rsvp_submit_v2() writes atomically.
 */

export type LookupResult =
  /**
   * `dietary` is the saved text to prefill (adults only, never a child's row), or null.
   * `notInvited`: the extra events this guest is not invited to (migration 108), so the form does not ask about them.
   */
  | { state: 'match'; displayName: string; dietary: string | null; notInvited: string[] }
  /** Several guests fit: the guest picks their own name from the list. */
  | { state: 'choose'; names: string[] }
  | { state: 'none' }
  | { state: 'ambiguous' }
  | { state: 'closed' }
  | { state: 'rate_limited' }
  | { state: 'error' }

export type SubmitResult =
  | { result: 'ok' }
  | { result: 'closed' | 'invalid' | 'rate_limited' | 'ambiguous' | 'error' }
  /** Person number `index` (0 = the guest filling in the form) could not be handled as typed. */
  | { result: 'person_ambiguous' | 'not_on_list' | 'not_allowed' | 'duplicate'; index: number }

type GuestRow = {
  id: string
  name: string
  dietary: string | null
  age_group: string
  invitation_status: string
}
type People = { guests: GuestRow[]; childIds: Set<string> }

const MAX_CHOICES = 12
const MAX_PEOPLE = 9

async function openProject(token: unknown): Promise<{ projectId: string } | { fail: 'closed' | 'rate_limited' | 'error' }> {
  if (!isPlausibleToken(token)) return { fail: 'closed' }
  const admin = createAdminClient()
  const { data, error } = await admin.rpc('rsvp_gate', { p_token: token })
  if (error || !data) return { fail: 'error' }
  const gateReply = data as { ok: boolean; project_id?: string; reason?: string }
  if (!gateReply.ok || !gateReply.project_id) return { fail: gateReply.reason === 'rate_limited' ? 'rate_limited' : 'closed' }
  return { projectId: gateReply.project_id }
}

async function loadPeople(projectId: string): Promise<People | null> {
  const admin = createAdminClient()
  const [guestsResult, parentLinksResult] = await Promise.all([
    admin.from('guests').select('id, name, dietary, age_group, invitation_status').eq('project_id', projectId),
    admin.from('guest_links').select('guest_b').eq('project_id', projectId).eq('relation', 'parent'),
  ])
  if (guestsResult.error || parentLinksResult.error) return null
  return {
    guests: (guestsResult.data ?? []) as GuestRow[],
    childIds: new Set((parentLinksResult.data ?? []).map((x: { guest_b: string }) => x.guest_b)),
  }
}

/** Saved details are offered only for an adult's own row: never a child (under 19, or the child in a parent link) or a rejected guest. */
function prefillAllowed(row: GuestRow, childIds: Set<string>): boolean {
  return row.age_group === 'adult' && !childIds.has(row.id) && row.invitation_status !== 'rejected'
}

const cleanName = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '')

/** A keyed hash of the visitor's address: enough to tell "the same visitor again", useless for finding the person. */
async function visitorHash(): Promise<string | null> {
  const h = await headers()
  const ip = (h.get('x-forwarded-for')?.split(',')[0] ?? h.get('x-real-ip') ?? '').trim()
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!ip || !key) return null
  return createHmac('sha256', key).update(`rsvp-visitor:${ip}`).digest('hex').slice(0, 32)
}

export async function lookupGuest(token: string, rawName: string): Promise<LookupResult> {
  const name = cleanName(rawName)
  if (name.length < 1 || name.length > 120) return { state: 'none' }

  const gate = await openProject(token)
  if ('fail' in gate) return { state: gate.fail }

  const people = await loadPeople(gate.projectId)
  if (!people) return { state: 'error' }

  const found = matchGuest(name, people.guests)
  if (found.kind === 'none') return { state: 'none' }
  if (found.kind === 'ambiguous') {
    // Two rows with the very same name cannot be told apart by the guest: ask them to contact the couple.
    const keys = new Set(found.candidates.map((c) => normalizeName(c.name)))
    if (found.candidates.length > MAX_CHOICES || keys.size !== found.candidates.length) return { state: 'ambiguous' }
    return { state: 'choose', names: found.candidates.map((c) => c.name).sort((a, b) => a.localeCompare(b)) }
  }

  const notInvited = await excludedDays(gate.projectId, found.guest.id)
  let dietary: string | null = null
  const saved = found.guest.dietary?.trim()
  if (saved && prefillAllowed(found.guest, people.childIds)) {
    // The lookup is recorded first; if it cannot be recorded, nothing is shown.
    const admin = createAdminClient()
    const { error } = await admin
      .from('rsvp_prefill_log')
      .insert({ project_id: gate.projectId, guest_id: found.guest.id, visitor_hash: await visitorHash() })
    if (!error) dietary = saved
  }
  return { state: 'match', displayName: found.guest.name, dietary, notInvited }
}

/** The extra events a guest is not invited to (migration 108). An error (e.g. before that migration) = invited to all. */
async function excludedDays(projectId: string, guestId: string): Promise<string[]> {
  const admin = createAdminClient()
  const { data, error } = await admin.from('guest_day_exclusions').select('day_id').eq('project_id', projectId).eq('guest_id', guestId)
  if (error) return []
  return ((data ?? []) as { day_id: string }[]).map((r) => r.day_id)
}

/**
 * For a person the guest is answering for: which extra events NOT to ask about, once their name matches someone on
 * the list. Anything else (no match, several matches, closed) returns an empty list, and the form asks about every event.
 * Counts as a lookup for the rate limit; returns no other detail about the person.
 */
export async function eventsNotInvited(token: string, rawName: string): Promise<string[]> {
  const name = cleanName(rawName)
  if (name.length < 1 || name.length > 120) return []
  const gate = await openProject(token)
  if ('fail' in gate) return []
  const people = await loadPeople(gate.projectId)
  if (!people) return []
  const found = matchGuest(name, people.guests)
  return found.kind === 'match' ? excludedDays(gate.projectId, found.guest.id) : []
}

export type PersonInput = {
  name: string
  /** Not for the first person (the guest filling in the form). */
  relation?: 'partner' | 'child' | 'other'
  status: string
  dietary: string
  /** Only for relation 'child'. */
  ageGroup?: string
  /** Migration 107: Yes / No for every extra event (event id → attending), when the project has extra events. */
  days?: Record<string, boolean>
}

export type SubmitInput = {
  /** people[0] is the guest filling in the form; the rest are the people they answer for. */
  people: PersonInput[]
  consent: boolean
  /** Honeypot: real people never fill this in. */
  website?: string
}

type ProjectCfg = { allow_plus_one: boolean; allow_answer_for_others: boolean; age_bands: string[] }

export async function submitRsvp(token: string, input: SubmitInput): Promise<SubmitResult> {
  // A bot that fills the hidden field is told it worked and nothing is stored.
  if (input.website && input.website.trim()) return { result: 'ok' }
  if (input.consent !== true) return { result: 'invalid' }
  if (!Array.isArray(input.people) || input.people.length < 1 || input.people.length > MAX_PEOPLE) return { result: 'invalid' }

  const gate = await openProject(token)
  if ('fail' in gate) return { result: gate.fail }

  const admin = createAdminClient()
  const [cfgRes, people, daysRes, exRes] = await Promise.all([
    admin.from('project_rsvp').select('allow_plus_one, allow_answer_for_others, age_bands').eq('project_id', gate.projectId).maybeSingle(),
    loadPeople(gate.projectId),
    admin.from('project_rsvp_days').select('id').eq('project_id', gate.projectId).eq('is_main', false),
    admin.from('guest_day_exclusions').select('guest_id, day_id').eq('project_id', gate.projectId),
  ])
  if (cfgRes.error || !cfgRes.data || !people) return { result: 'error' }
  const cfg = cfgRes.data as ProjectCfg
  // Extra events (migration 107). An error (e.g. before the migration has run) means none: the form asks one question.
  const extraIds = daysRes.error ? [] : ((daysRes.data ?? []) as { id: string }[]).map((d) => d.id)
  // Migration 108: guest id → extra events they are not invited to.
  const excluded = new Map<string, Set<string>>()
  for (const r of (exRes.error ? [] : exRes.data ?? []) as { guest_id: string; day_id: string }[]) {
    if (!excluded.has(r.guest_id)) excluded.set(r.guest_id, new Set())
    excluded.get(r.guest_id)!.add(r.day_id)
  }

  const used = new Set<string>()
  const payload: Record<string, unknown>[] = []

  for (let i = 0; i < input.people.length; i++) {
    const person = input.people[i]
    const name = cleanName(person?.name)
    if (name.length < 1 || name.length > 120) return { result: 'invalid' }
    if (!(RSVP_STATUSES as string[]).includes(person.status)) return { result: 'invalid' }
    const status = person.status as RsvpStatus
    if (typeof person.dietary !== 'string' || person.dietary.length > 500) return { result: 'invalid' }

    const found = matchGuest(name, people.guests)

    // Every extra event the person is invited to needs a Yes or a No. Answers for events they are not invited
    // to (migration 108) are dropped; anything that is not an extra event is refused.
    let days: Record<string, boolean> | undefined
    if (extraIds.length > 0) {
      const sent = person.days && typeof person.days === 'object' ? person.days : {}
      if (Object.keys(sent).some((k) => !extraIds.includes(k))) return { result: 'invalid' }
      const out = found.kind === 'match' ? excluded.get(found.guest.id) : undefined
      const asked = extraIds.filter((id) => !out?.has(id))
      if (asked.some((id) => typeof sent[id] !== 'boolean')) return { result: 'invalid' }
      days = Object.fromEntries(asked.map((id) => [id, sent[id]]))
    }
    const away = status === 'declined' && !Object.values(days ?? {}).some(Boolean)

    let relation: string | undefined
    let ageGroup = 'adult'
    if (i > 0) {
      if (person.relation !== 'partner' && person.relation !== 'child' && person.relation !== 'other') return { result: 'invalid' }
      relation = person.relation
      if (relation === 'child') {
        // With no age bands set up, nobody is asked and a child is simply "child".
        if (cfg.age_bands.length === 0) ageGroup = 'child'
        else if (typeof person.ageGroup === 'string' && cfg.age_bands.includes(person.ageGroup)) ageGroup = person.ageGroup
        else return { result: 'invalid' }
      }
    }

    if (found.kind === 'ambiguous') return i === 0 ? { result: 'ambiguous' } : { result: 'person_ambiguous', index: i }

    let guestId: string | null = null
    let mode: 'replace' | 'append' = 'append'
    if (found.kind === 'match') {
      if (used.has(found.guest.id)) return { result: 'duplicate', index: i }
      if (i > 0 && !cfg.allow_answer_for_others) return { result: 'not_allowed', index: i }
      guestId = found.guest.id
      used.add(found.guest.id)
      // The guest saw their saved details in the box and edited them: what they send replaces them.
      if (i === 0 && prefillAllowed(found.guest, people.childIds)) mode = 'replace'
    } else if (i > 0 && !cfg.allow_plus_one) {
      return { result: 'not_on_list', index: i }
    }

    payload.push({
      guest_id: guestId,
      name,
      relation,
      status,
      // Data minimisation: someone who is not coming to anything is not asked for, and we do not keep, dietary needs.
      dietary: away ? '' : person.dietary,
      dietary_mode: mode,
      age_group: ageGroup,
      ...(days ? { days } : {}),
    })
  }

  const { data, error } = await admin.rpc('rsvp_submit_v2', { p_token: token, p_people: payload, p_consent: true })
  if (error || !data) return { result: 'error' }
  const reply = data as { result: string; index?: number }
  switch (reply.result) {
    case 'ok':
      return { result: 'ok' }
    case 'closed':
    case 'invalid':
    case 'rate_limited':
      return { result: reply.result }
    case 'not_on_list':
      return { result: 'not_on_list', index: reply.index ?? 1 }
    default:
      return { result: 'error' }
  }
}

// ── Day of the event (migration 071) ─────────────────────────────────────────

export type DayOfRefresh = { state: 'active'; payload: DayOfPayload } | { state: 'inactive' } | { state: 'error' }

/**
 * The day view's schedule again (the page asks every minute or so, and when it comes back to the screen), so live
 * time changes reach guests. `simulateAt` (epoch ms) is honoured only for a planner previewing their own project.
 */
export async function refreshDayOf(token: string, simulateAt?: number | null): Promise<DayOfRefresh> {
  if (!isPlausibleToken(token)) return { state: 'inactive' }
  const admin = createAdminClient()
  const { data } = await admin.from('project_rsvp').select('project_id, enabled, day_of_mode, seat_finder_from').eq('token', token).maybeSingle()
  if (!data) return { state: 'inactive' }
  const preview = typeof simulateAt === 'number' && Number.isFinite(simulateAt) ? await plannerCanPreview(data.project_id) : false
  if (!data.enabled && !preview) return { state: 'inactive' }
  const { data: project } = await admin.from('projects').select('event_date').eq('id', data.project_id).maybeSingle()
  const tz = await projectTimezone(admin, data.project_id)
  try {
    const payload = await loadDayOf(admin, data, project?.event_date ?? null, tz, preview ? simulateAt! : Date.now())
    return payload ? { state: 'active', payload } : { state: 'inactive' }
  } catch {
    return { state: 'error' }
  }
}

export type SeatResult =
  | { state: 'found'; displayName: string; seats: { table: TableView; mineChairId: string; map: RoomMap | null }[] }
  | { state: 'not_seated'; displayName: string }
  | { state: 'choose'; names: string[] }
  | { state: 'none' | 'ambiguous' | 'locked' | 'closed' | 'rate_limited' | 'error' }

/** The guest's table and who else sits there. Only on the wedding day, from the planner's unlock time. */
export async function findSeat(token: string, rawName: string, simulateAt?: number | null): Promise<SeatResult> {
  const name = cleanName(rawName)
  if (name.length < 1 || name.length > 120) return { state: 'none' }
  if (!isPlausibleToken(token)) return { state: 'closed' }
  const admin = createAdminClient()

  const { data: cfg } = await admin.from('project_rsvp').select('project_id, enabled, day_of_mode, seat_finder_from').eq('token', token).maybeSingle()
  if (!cfg) return { state: 'closed' }
  const preview = typeof simulateAt === 'number' && Number.isFinite(simulateAt) ? await plannerCanPreview(cfg.project_id) : false
  const { data: project } = await admin.from('projects').select('event_date, venue_id').eq('id', cfg.project_id).maybeSingle()
  const tz = await projectTimezone(admin, cfg.project_id)
  const day = await loadDayOf(admin, cfg, project?.event_date ?? null, tz, preview ? simulateAt! : Date.now())
  if (!day || day.seatFinderFrom === null) return { state: 'closed' }
  const nowMin = minutesIntoDay(day.date, zonedNow(tz, preview ? simulateAt! : Date.now()))
  if (nowMin < day.seatFinderFrom) return { state: 'locked' }

  // Same token checks and its own rate limit (a planner's preview skips the counter).
  if (!preview) {
    const { data: gate, error } = await admin.rpc('rsvp_seat_gate', { p_token: token })
    const reply = gate as { ok: boolean; reason?: string } | null
    if (error || !reply) return { state: 'error' }
    if (!reply.ok) return { state: reply.reason === 'rate_limited' ? 'rate_limited' : 'closed' }
  }

  const [guestsRes, assignRes, objectsRes, roomsRes] = await Promise.all([
    admin.from('guests').select('id, name, rsvp_status, invitation_status').eq('project_id', cfg.project_id),
    admin.from('seat_assignments').select('guest_id, layout_object_id').eq('project_id', cfg.project_id),
    admin.from('layout_objects').select('id, room_id, catalog_item_id, position_x_cm, position_y_cm, rotation_deg, extra_data').eq('project_id', cfg.project_id),
    project?.venue_id
      ? admin.from('rooms').select('id, name, floor_polygon, bounding_box_width_cm, bounding_box_depth_cm').eq('venue_id', project.venue_id)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (guestsRes.error || assignRes.error || objectsRes.error || roomsRes.error) return { state: 'error' }

  // People who are not coming are not shown, and cannot be looked up.
  type G = { id: string; name: string; rsvp_status: string | null; invitation_status: string }
  const guests = ((guestsRes.data ?? []) as G[]).filter((g) => g.rsvp_status !== 'declined' && g.invitation_status !== 'rejected')
  const found = matchGuest(name, guests)
  if (found.kind === 'none') return { state: 'none' }
  if (found.kind === 'ambiguous') {
    const keys = new Set(found.candidates.map((c) => normalizeName(c.name)))
    if (found.candidates.length > MAX_CHOICES || keys.size !== found.candidates.length) return { state: 'ambiguous' }
    return { state: 'choose', names: found.candidates.map((c) => c.name).sort((a, b) => a.localeCompare(b)) }
  }

  const objects = (objectsRes.data ?? []) as RawObject[]
  const catalogIds = [...new Set(objects.map((o) => o.catalog_item_id))]
  const { data: catalogRows } = catalogIds.length
    ? await admin.from('catalog_items').select('id, name, category, width_cm, depth_cm').in('id', catalogIds)
    : { data: [] }
  const catalog: RawCatalog = Object.fromEntries((catalogRows ?? []).map((c) => [c.id, c]))
  const rooms: RawRoom[] = ((roomsRes.data ?? []) as { id: string; name: string; floor_polygon: { x: number; y: number }[] | null; bounding_box_width_cm: number; bounding_box_depth_cm: number }[]).map((r) => ({
    id: r.id,
    name: r.name,
    polygon: Array.isArray(r.floor_polygon) ? r.floor_polygon : [],
    widthCm: r.bounding_box_width_cm,
    depthCm: r.bounding_box_depth_cm,
  }))
  const index = buildSeatIndex(objects, catalog, rooms, assignRes.data ?? [], guests)
  const mine = index.seatsOf.get(found.guest.id) ?? []
  if (mine.length === 0) return { state: 'not_seated', displayName: found.guest.name }

  const seats = mine.map((s) => {
    const table = index.tables.find((t) => t.id === s.tableId)!
    // Guest ids stay on the server: the page only needs names and which chair is theirs.
    const clean: TableView = { ...table, chairs: table.chairs.map((c) => ({ ...c, guestId: null })) }
    return { table: clean, mineChairId: s.chairId, map: index.maps.get(table.roomId) ?? null }
  })
  return { state: 'found', displayName: found.guest.name, seats }
}
