import { supabase } from './client'
import type { DbGuest, DbGuestLink, DbProjectRsvp } from '@/types/db'
import type { RsvpStatus } from '@/lib/rsvp'
import { newReadableToken, type RsvpLinkSeed } from '@/lib/rsvpLink'

// RSVP data access for the planner side (migration 025). Browser client; RLS
// (planner_can_access_project) is the real gate. Guests answering through the
// public link never touch these: that path is server-only (app/rsvp/[token]).

export type RsvpSettings = {
  enabled: boolean
  deadline: string | null
  welcome_message: string | null
  /** Guests may add people who are not on the list. */
  allow_plus_one: boolean
  /** Guests may answer for people on the list, in the same submission. */
  allow_answer_for_others: boolean
  age_bands: ('baby' | 'child' | 'teen')[]
  companion_note: string | null
  default_lang: 'es' | 'en' | 'fr'
  section_order: string[]
  /** Migration 071: which event days the link shows the day view on. */
  day_of_mode: 'off' | 'wedding' | 'all'
  /** "HH:MM" from which guests can find their seat on the wedding day; null = no seat finder. */
  seat_finder_from: string | null
}

/** What the link's readable part is made of: the couple's names (or the venue's), and the wedding date. */
async function linkSeed(projectId: string): Promise<RsvpLinkSeed> {
  const { data } = await supabase.from('projects').select('couple_names, event_date, venues(name)').eq('id', projectId).maybeSingle()
  const venue = (data?.venues as unknown as { name: string } | null) ?? null
  return { coupleNames: data?.couple_names ?? null, eventDate: data?.event_date ?? null, venueName: venue?.name ?? null }
}

/** Creates the project's RSVP row with a readable link if it has none. An existing row is never touched, so sent links keep working. */
async function ensureRsvpRow(projectId: string): Promise<void> {
  const { data: existing } = await supabase.from('project_rsvp').select('project_id').eq('project_id', projectId).maybeSingle()
  if (existing) return
  const seed = await linkSeed(projectId)
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await supabase
      .from('project_rsvp')
      .upsert({ project_id: projectId, token: newReadableToken(seed) }, { onConflict: 'project_id', ignoreDuplicates: true })
    if (!error) return
    if (error.code !== '23505') throw error // 23505 = that token is taken (practically never); try another code
  }
}

/** Creates the project's RSVP row on first use (with a readable link), or updates it. */
export async function saveRsvpSettings(projectId: string, s: RsvpSettings): Promise<DbProjectRsvp> {
  await ensureRsvpRow(projectId)
  const { data, error } = await supabase
    .from('project_rsvp')
    .upsert(
      {
        project_id: projectId,
        enabled: s.enabled,
        deadline: s.deadline || null,
        welcome_message: s.welcome_message?.trim() || null,
        allow_plus_one: s.allow_plus_one,
        allow_answer_for_others: s.allow_answer_for_others,
        age_bands: s.age_bands,
        companion_note: s.companion_note?.trim() || null,
        default_lang: s.default_lang,
        section_order: s.section_order,
        day_of_mode: s.day_of_mode,
        seat_finder_from: s.seat_finder_from || null,
      },
      { onConflict: 'project_id' },
    )
    .select('*')
    .single()
  if (error) throw error
  return data as DbProjectRsvp
}

/** The old link stops working immediately. Answers already given are kept. */
export async function regenerateRsvpToken(projectId: string): Promise<DbProjectRsvp> {
  const seed = await linkSeed(projectId)
  for (let attempt = 0; ; attempt++) {
    const { data, error } = await supabase
      .from('project_rsvp')
      .update({ token: newReadableToken(seed) })
      .eq('project_id', projectId)
      .select('*')
      .single()
    if (!error) return data as DbProjectRsvp
    if (error.code !== '23505' || attempt >= 2) throw error
  }
}

/** The planner records or corrects an answer (status null = back to pending). */
export async function setGuestRsvp(id: string, status: RsvpStatus | null): Promise<DbGuest> {
  const patch = status
    ? { rsvp_status: status, rsvp_at: new Date().toISOString(), rsvp_source: 'planner' as const }
    : { rsvp_status: null, rsvp_at: null, rsvp_source: null }
  const { data, error } = await supabase.from('guests').update(patch).eq('id', id).select('*').single()
  if (error) throw error
  return data as DbGuest
}

/** The planner has looked at a guest who was added or changed through the link: every reason is cleared. */
export async function markRsvpReviewed(id: string): Promise<DbGuest> {
  const { data, error } = await supabase.from('guests').update({ rsvp_needs_review: false, rsvp_review: [] }).eq('id', id).select('*').single()
  if (error) throw error
  return data as DbGuest
}

/** Rejects a person: their link answers are kept as versions but change nothing and are not counted. `false` undoes it. */
export async function setGuestRejected(id: string, rejected: boolean): Promise<DbGuest> {
  const patch = rejected
    ? { invitation_status: 'rejected' as const, rsvp_needs_review: false, rsvp_review: [] }
    : { invitation_status: 'invited' as const }
  const { data, error } = await supabase.from('guests').update(patch).eq('id', id).select('*').single()
  if (error) throw error
  return data as DbGuest
}

// ── Links between guests (migration 069) ────────────────────────────────────

/** partner: stored once, smaller id first. parent: `a` is the parent. companion: `a` is the guest who brought `b`. */
export async function addGuestLink(projectId: string, a: string, b: string, relation: DbGuestLink['relation']): Promise<DbGuestLink> {
  if (a === b) throw new Error('A guest cannot be linked to themselves')
  const [guest_a, guest_b] = relation === 'partner' && a > b ? [b, a] : [a, b]
  const { data, error } = await supabase.from('guest_links').insert({ project_id: projectId, guest_a, guest_b, relation }).select('*').single()
  if (error) throw error
  return data as DbGuestLink
}

export async function deleteGuestLink(id: string): Promise<void> {
  const { error } = await supabase.from('guest_links').delete().eq('id', id)
  if (error) throw error
}

// ── Page content ────────────────────────────────────────────────────────────
// Images go to the private rsvp-media bucket. Upload first, then the row, then delete the old file,
// so a failure part-way never breaks the page.

import { RSVP_MEDIA_BUCKET } from '@/lib/rsvpContent'
import type { DbRsvpHotel, DbRsvpPhoto } from '@/types/db'

export type RsvpContentPatch = Partial<{
  schedule: string | null
  schedule_title: string | null
  map_url: string | null
  area_text: string | null
  show_details: boolean
  show_area: boolean
  show_hotels: boolean
  show_schedule: boolean
  cover_path: string | null
  cover_zoom: number
  cover_x: number
  cover_y: number
  cover_rotation: number
  cover_m_zoom: number | null
  cover_m_x: number | null
  cover_m_y: number | null
  cover_m_rotation: number | null
  show_map: boolean
  map_address: string | null
  map_lat: number | null
  map_lng: number | null
}>

/** Upserts only the given content columns (creates the row, switched off and with a readable link, on first use). */
export async function saveRsvpContent(projectId: string, patch: RsvpContentPatch): Promise<DbProjectRsvp> {
  await ensureRsvpRow(projectId)
  const { data, error } = await supabase
    .from('project_rsvp')
    .upsert({ project_id: projectId, ...patch }, { onConflict: 'project_id' })
    .select('*')
    .single()
  if (error) throw error
  return data as DbProjectRsvp
}

export async function signMediaUrls(paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  if (paths.length === 0) return out
  const { data } = await supabase.storage.from(RSVP_MEDIA_BUCKET).createSignedUrls(paths, 3600)
  for (const s of data ?? []) if (s.path && s.signedUrl) out[s.path] = s.signedUrl
  return out
}

async function uploadImage(teamId: string, projectId: string, jpeg: Blob): Promise<string> {
  const path = `${teamId}/${projectId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(RSVP_MEDIA_BUCKET).upload(path, jpeg, { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
  return path
}

const removeFiles = (paths: (string | null)[]) => {
  const list = paths.filter((p): p is string => !!p)
  return list.length ? supabase.storage.from(RSVP_MEDIA_BUCKET).remove(list) : Promise.resolve()
}

export async function setCoverPhoto(a: { teamId: string; projectId: string; jpeg: Blob; previousPath: string | null }): Promise<{ cfg: DbProjectRsvp; url: string | null }> {
  const path = await uploadImage(a.teamId, a.projectId, a.jpeg)
  try {
    const cfg = await saveRsvpContent(a.projectId, { cover_path: path, cover_zoom: 1, cover_x: 50, cover_y: 50, cover_rotation: 0, cover_m_zoom: null, cover_m_x: null, cover_m_y: null, cover_m_rotation: null })
    await removeFiles([a.previousPath])
    return { cfg, url: (await signMediaUrls([path]))[path] ?? null }
  } catch (e) {
    await removeFiles([path])
    throw e
  }
}

export async function removeCoverPhoto(projectId: string, path: string): Promise<DbProjectRsvp> {
  const cfg = await saveRsvpContent(projectId, { cover_path: null, cover_zoom: 1, cover_x: 50, cover_y: 50, cover_rotation: 0, cover_m_zoom: null, cover_m_x: null, cover_m_y: null, cover_m_rotation: null })
  await removeFiles([path])
  return cfg
}

export async function addAreaPhoto(a: { teamId: string; projectId: string; jpeg: Blob; position: number }): Promise<{ photo: DbRsvpPhoto; url: string | null }> {
  const path = await uploadImage(a.teamId, a.projectId, a.jpeg)
  const { data, error } = await supabase
    .from('project_rsvp_photos')
    .insert({ project_id: a.projectId, path, position: a.position })
    .select('*')
    .single()
  if (error) {
    await removeFiles([path])
    throw error
  }
  return { photo: data as DbRsvpPhoto, url: (await signMediaUrls([path]))[path] ?? null }
}

export async function updateAreaPhotoCaption(id: string, caption: string | null): Promise<DbRsvpPhoto> {
  const { data, error } = await supabase.from('project_rsvp_photos').update({ caption: caption?.trim() || null }).eq('id', id).select('*').single()
  if (error) throw error
  return data as DbRsvpPhoto
}

export async function deleteAreaPhoto(photo: Pick<DbRsvpPhoto, 'id' | 'path'>): Promise<void> {
  const { error } = await supabase.from('project_rsvp_photos').delete().eq('id', photo.id)
  if (error) throw error
  await removeFiles([photo.path])
}

export type HotelInput = {
  name: string
  address: string | null
  url: string | null
  booking_note: string | null
  description: string | null
  maps_url: string | null
  lat: number | null
  lng: number | null
}

export async function createHotel(projectId: string, input: HotelInput, position: number): Promise<DbRsvpHotel> {
  const { data, error } = await supabase
    .from('project_rsvp_hotels')
    .insert({ project_id: projectId, ...input, name: input.name.trim(), position })
    .select('*')
    .single()
  if (error) throw error
  return data as DbRsvpHotel
}

export async function updateHotel(id: string, input: HotelInput): Promise<DbRsvpHotel> {
  const { data, error } = await supabase
    .from('project_rsvp_hotels')
    .update({ ...input, name: input.name.trim() })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as DbRsvpHotel
}

export async function deleteHotel(hotel: Pick<DbRsvpHotel, 'id' | 'image_path'>): Promise<void> {
  const { error } = await supabase.from('project_rsvp_hotels').delete().eq('id', hotel.id)
  if (error) throw error
  await removeFiles([hotel.image_path])
}

export async function setHotelImage(a: { teamId: string; projectId: string; hotelId: string; jpeg: Blob; previousPath: string | null }): Promise<{ hotel: DbRsvpHotel; url: string | null }> {
  const path = await uploadImage(a.teamId, a.projectId, a.jpeg)
  const { data, error } = await supabase.from('project_rsvp_hotels').update({ image_path: path }).eq('id', a.hotelId).select('*').single()
  if (error) {
    await removeFiles([path])
    throw error
  }
  await removeFiles([a.previousPath])
  return { hotel: data as DbRsvpHotel, url: (await signMediaUrls([path]))[path] ?? null }
}

export async function removeHotelImage(hotelId: string, path: string): Promise<DbRsvpHotel> {
  const { data, error } = await supabase.from('project_rsvp_hotels').update({ image_path: null }).eq('id', hotelId).select('*').single()
  if (error) throw error
  await removeFiles([path])
  return data as DbRsvpHotel
}

export type TranslateOutcome = 'ok' | 'not_configured' | 'failed'

/** Translates page text that has no up-to-date translation. Never throws: on failure guests just see the original text. */
export async function translateRsvpText(projectId: string): Promise<TranslateOutcome> {
  try {
    const res = await fetch('/api/rsvp/translate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId }) })
    if (res.status === 503) return 'not_configured'
    const body = (await res.json().catch(() => null)) as { ok?: boolean } | null
    return body?.ok ? 'ok' : 'failed'
  } catch {
    return 'failed'
  }
}

// ── Day by day (migration 056) ──────────────────────────────────────────────

import type { DbRsvpEvent } from '@/types/db'

export type EventInput = {
  event_date: string | null
  starts_at: string | null
  ends_at: string | null
  title: string
  location: string | null
  description: string | null
  tag: string | null
}

export async function createEvent(projectId: string, input: EventInput, position: number): Promise<DbRsvpEvent> {
  const { data, error } = await supabase
    .from('project_rsvp_events')
    .insert({ project_id: projectId, ...input, title: input.title.trim(), position })
    .select('*')
    .single()
  if (error) throw error
  return data as DbRsvpEvent
}

export async function updateEvent(id: string, input: EventInput): Promise<DbRsvpEvent> {
  const { data, error } = await supabase.from('project_rsvp_events').update({ ...input, title: input.title.trim() }).eq('id', id).select('*').single()
  if (error) throw error
  return data as DbRsvpEvent
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from('project_rsvp_events').delete().eq('id', id)
  if (error) throw error
}

// ── Day of the event (migration 071) ────────────────────────────────────────

import type { DbTimetableBlock } from '@/types/db'

/** Which timetable items guests see on the day, and their title for guests only (null = the block's own title). */
export async function saveGuestItems(changes: { id: string; guest_visible: boolean; guest_title: string | null }[]): Promise<DbTimetableBlock[]> {
  const out: DbTimetableBlock[] = []
  for (const c of changes) {
    const { data, error } = await supabase
      .from('timetable_blocks')
      .update({ guest_visible: c.guest_visible, guest_title: c.guest_title?.trim() || null })
      .eq('id', c.id)
      .select('*')
      .single()
    if (error) throw error
    out.push(data as DbTimetableBlock)
  }
  return out
}

// ── Events guests answer for (migration 107) ────────────────────────────────

import type { DbRsvpDay, DbGuestDayAnswer } from '@/types/db'

/** The project's events, in order. Empty when there are none, or before migration 107 has run. */
export async function listRsvpDays(projectId: string): Promise<DbRsvpDay[]> {
  const { data, error } = await supabase.from('project_rsvp_days').select('*').eq('project_id', projectId).order('position').order('created_at')
  if (error) return []
  return (data ?? []) as DbRsvpDay[]
}

/** Adds an extra event. The first extra also creates the main event (the existing RSVP answer), named `mainName`. */
export async function addRsvpDay(projectId: string, current: DbRsvpDay[], input: { name: string; event_date: string | null }, mainName: string): Promise<DbRsvpDay[]> {
  const out = [...current]
  if (!out.some((d) => d.is_main)) {
    const { data, error } = await supabase
      .from('project_rsvp_days')
      .insert({ project_id: projectId, name: mainName.trim(), is_main: true, position: 0 })
      .select('*')
      .single()
    if (error) throw error
    out.unshift(data as DbRsvpDay)
  }
  const position = out.reduce((m, d) => Math.max(m, d.position), 0) + 1
  const { data, error } = await supabase
    .from('project_rsvp_days')
    .insert({ project_id: projectId, name: input.name.trim(), event_date: input.event_date || null, position })
    .select('*')
    .single()
  if (error) throw error
  return [...out, data as DbRsvpDay]
}

export async function updateRsvpDay(id: string, patch: { name?: string; event_date?: string | null }): Promise<DbRsvpDay> {
  const row: Record<string, unknown> = {}
  if (patch.name !== undefined) row.name = patch.name.trim()
  if (patch.event_date !== undefined) row.event_date = patch.event_date || null
  const { data, error } = await supabase.from('project_rsvp_days').update(row).eq('id', id).select('*').single()
  if (error) throw error
  return data as DbRsvpDay
}

/** Removes an extra event and every answer to it. The main event cannot be removed. */
export async function deleteRsvpDay(id: string): Promise<void> {
  const { error } = await supabase.from('project_rsvp_days').delete().eq('id', id)
  if (error) throw error
}

/** Saves the order: each event's position is its index in `ordered`. */
export async function reorderRsvpDays(ordered: DbRsvpDay[]): Promise<DbRsvpDay[]> {
  const out: DbRsvpDay[] = []
  for (let i = 0; i < ordered.length; i++) {
    const d = ordered[i]
    if (d.position === i) {
      out.push(d)
      continue
    }
    const { data, error } = await supabase.from('project_rsvp_days').update({ position: i }).eq('id', d.id).select('*').single()
    if (error) throw error
    out.push(data as DbRsvpDay)
  }
  return out
}

/** Every Yes / No for the project's extra events. Empty before migration 107 has run. */
export async function listGuestDayAnswers(projectId: string): Promise<DbGuestDayAnswer[]> {
  const { data, error } = await supabase.from('guest_day_answers').select('*').eq('project_id', projectId)
  if (error) return []
  return (data ?? []) as DbGuestDayAnswer[]
}

/** The planner sets (true / false) or clears (null) one guest's answer for one extra event. */
export async function setGuestDayAnswer(projectId: string, guestId: string, dayId: string, attending: boolean | null): Promise<DbGuestDayAnswer | null> {
  if (attending === null) {
    const { error } = await supabase.from('guest_day_answers').delete().eq('guest_id', guestId).eq('day_id', dayId)
    if (error) throw error
    return null
  }
  const { data, error } = await supabase
    .from('guest_day_answers')
    .upsert({ guest_id: guestId, day_id: dayId, project_id: projectId, attending, source: 'planner', answered_at: new Date().toISOString() }, { onConflict: 'guest_id,day_id' })
    .select('*')
    .single()
  if (error) throw error
  return data as DbGuestDayAnswer
}

// ── Not invited to an extra event (migration 108) ───────────────────────────

/** The planner invites (true) or leaves out (false) a guest for one extra event. Leaving out removes their answer for it. */
export async function setGuestDayInvite(projectId: string, guestId: string, dayId: string, invited: boolean): Promise<void> {
  const { error } = invited
    ? await supabase.from('guest_day_exclusions').delete().eq('guest_id', guestId).eq('day_id', dayId)
    : await supabase.from('guest_day_exclusions').upsert({ guest_id: guestId, day_id: dayId, project_id: projectId }, { onConflict: 'guest_id,day_id', ignoreDuplicates: true })
  if (error) throw error
}
