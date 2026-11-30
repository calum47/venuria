'use server'

import { createHmac } from 'node:crypto'
import { headers } from 'next/headers'
import { createAdminClient } from '@/lib/supabase/admin'
import { RSVP_STATUSES, isPlausibleToken, matchGuest, normalizeName, type RsvpStatus } from '@/lib/rsvp'

/**
 * Public RSVP actions (migrations 025 and 069). No session exists, so everything runs
 * with the service-role client — which is why every step re-validates and why
 * the client is never trusted to say WHICH guest it is: the typed name is
 * matched again here, on the server, on every call.
 *
 * rsvp_gate() validates the token, applies open/deadline and rate-limits name
 * lookups; rsvp_submit_v2() does the write atomically with its own checks.
 */

export type LookupResult =
  /** `dietary` is the saved text to prefill (adults only, never a child's row), or null. */
  | { state: 'match'; displayName: string; dietary: string | null }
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
  const r = data as { ok: boolean; project_id?: string; reason?: string }
  if (!r.ok || !r.project_id) return { fail: r.reason === 'rate_limited' ? 'rate_limited' : 'closed' }
  return { projectId: r.project_id }
}

async function loadPeople(projectId: string): Promise<People | null> {
  const admin = createAdminClient()
  const [g, l] = await Promise.all([
    admin.from('guests').select('id, name, dietary, age_group, invitation_status').eq('project_id', projectId),
    admin.from('guest_links').select('guest_b').eq('project_id', projectId).eq('relation', 'parent'),
  ])
  if (g.error || l.error) return null
  return {
    guests: (g.data ?? []) as GuestRow[],
    childIds: new Set((l.data ?? []).map((x: { guest_b: string }) => x.guest_b)),
  }
}

/**
 * Saved details may only be offered to an adult's own row. A child's row (anyone under 19, or anyone who is
 * the child in a parent link) and a row the couple rejected never are: whoever types a name must not see a
 * child's data, and the form never offers it back.
 */
function prefillAllowed(g: GuestRow, childIds: Set<string>): boolean {
  return g.age_group === 'adult' && !childIds.has(g.id) && g.invitation_status !== 'rejected'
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

  const m = matchGuest(name, people.guests)
  if (m.kind === 'none') return { state: 'none' }
  if (m.kind === 'ambiguous') {
    // Two rows with the very same name cannot be told apart by the guest: ask them to contact the couple.
    const keys = new Set(m.candidates.map((c) => normalizeName(c.name)))
    if (m.candidates.length > MAX_CHOICES || keys.size !== m.candidates.length) return { state: 'ambiguous' }
    return { state: 'choose', names: m.candidates.map((c) => c.name).sort((a, b) => a.localeCompare(b)) }
  }

  let dietary: string | null = null
  const saved = m.guest.dietary?.trim()
  if (saved && prefillAllowed(m.guest, people.childIds)) {
    // The lookup is recorded first; if it cannot be recorded, nothing is shown.
    const admin = createAdminClient()
    const { error } = await admin
      .from('rsvp_prefill_log')
      .insert({ project_id: gate.projectId, guest_id: m.guest.id, visitor_hash: await visitorHash() })
    if (!error) dietary = saved
  }
  return { state: 'match', displayName: m.guest.name, dietary }
}

export type PersonInput = {
  name: string
  /** Not for the first person (the guest filling in the form). */
  relation?: 'partner' | 'child' | 'other'
  status: string
  dietary: string
  /** Only for relation 'child'. */
  ageGroup?: string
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
  const [cfgRes, people] = await Promise.all([
    admin.from('project_rsvp').select('allow_plus_one, allow_answer_for_others, age_bands').eq('project_id', gate.projectId).maybeSingle(),
    loadPeople(gate.projectId),
  ])
  if (cfgRes.error || !cfgRes.data || !people) return { result: 'error' }
  const cfg = cfgRes.data as ProjectCfg

  const used = new Set<string>()
  const payload: Record<string, unknown>[] = []

  for (let i = 0; i < input.people.length; i++) {
    const p = input.people[i]
    const name = cleanName(p?.name)
    if (name.length < 1 || name.length > 120) return { result: 'invalid' }
    if (!(RSVP_STATUSES as string[]).includes(p.status)) return { result: 'invalid' }
    const status = p.status as RsvpStatus
    if (typeof p.dietary !== 'string' || p.dietary.length > 500) return { result: 'invalid' }

    let relation: string | undefined
    let ageGroup = 'adult'
    if (i > 0) {
      if (p.relation !== 'partner' && p.relation !== 'child' && p.relation !== 'other') return { result: 'invalid' }
      relation = p.relation
      if (relation === 'child') {
        // With no age bands set up, nobody is asked and a child is simply "child".
        if (cfg.age_bands.length === 0) ageGroup = 'child'
        else if (typeof p.ageGroup === 'string' && cfg.age_bands.includes(p.ageGroup)) ageGroup = p.ageGroup
        else return { result: 'invalid' }
      }
    }

    const m = matchGuest(name, people.guests)
    if (m.kind === 'ambiguous') return i === 0 ? { result: 'ambiguous' } : { result: 'person_ambiguous', index: i }

    let guestId: string | null = null
    let mode: 'replace' | 'append' = 'append'
    if (m.kind === 'match') {
      if (used.has(m.guest.id)) return { result: 'duplicate', index: i }
      if (i > 0 && !cfg.allow_answer_for_others) return { result: 'not_allowed', index: i }
      guestId = m.guest.id
      used.add(m.guest.id)
      // The guest saw their saved details in the box and edited them: what they send replaces them.
      if (i === 0 && prefillAllowed(m.guest, people.childIds)) mode = 'replace'
    } else if (i > 0 && !cfg.allow_plus_one) {
      return { result: 'not_on_list', index: i }
    }

    payload.push({
      guest_id: guestId,
      name,
      relation,
      status,
      // Data minimisation: someone who is not coming is not asked for, and we do not keep, dietary needs.
      dietary: status === 'declined' ? '' : p.dietary,
      dietary_mode: mode,
      age_group: ageGroup,
    })
  }

  const { data, error } = await admin.rpc('rsvp_submit_v2', { p_token: token, p_people: payload, p_consent: true })
  if (error || !data) return { result: 'error' }
  const r = data as { result: string; index?: number }
  switch (r.result) {
    case 'ok':
      return { result: 'ok' }
    case 'closed':
    case 'invalid':
    case 'rate_limited':
      return { result: r.result }
    case 'not_on_list':
      return { result: 'not_on_list', index: r.index ?? 1 }
    default:
      return { result: 'error' }
  }
}
