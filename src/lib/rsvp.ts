/**
 * RSVP over a shared link (migration 025). Pure helpers, no I/O, so the matching
 * rules and the counts can be tested without a database.
 */

export type RsvpStatus = 'attending' | 'declined' | 'maybe'
export const RSVP_STATUSES: RsvpStatus[] = ['attending', 'declined', 'maybe']

// Link tokens (readable "names-date-code" ones and the older 64-hex ones) live in rsvpLink.ts.
export { isPlausibleToken } from './rsvpLink'

// ── Name matching ───────────────────────────────────────────────────────────

/** Lowercase, accents and punctuation removed, spaces collapsed. "María  García-López" → "maria garcia lopez". */
export function normalizeName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const tokens = (s: string) => normalizeName(s).split(' ').filter(Boolean)

export type MatchResult<G> =
  | { kind: 'none' }
  | { kind: 'match'; guest: G }
  /** More than one guest fits, or the typed name is too short to tell. `candidates` are the guests that fit (may be empty). */
  | { kind: 'ambiguous'; candidates: G[] }

/**
 * Finds the one guest a typed name refers to.
 *  1. Same name once accents, case and punctuation are ignored (word order ignored too).
 *  2. Otherwise a name that contains, or is contained in, a guest name, as long as
 *     the shorter side has at least two words ("Maria Garcia" ↔ "Maria Garcia Lopez").
 * A single word never matches loosely: if it is part of any guest's name we say
 * "ambiguous" (ask for the full name) instead of creating a duplicate.
 * Exactly one candidate is a match; several is ambiguous; none is none.
 */
export function matchGuest<G extends { id: string; name: string }>(typed: string, guests: G[]): MatchResult<G> {
  const t = tokens(typed)
  if (t.length === 0) return { kind: 'none' }
  const sortedKey = [...t].sort().join(' ')

  const exact = guests.filter((g) => [...tokens(g.name)].sort().join(' ') === sortedKey)
  if (exact.length === 1) return { kind: 'match', guest: exact[0] }
  if (exact.length > 1) return { kind: 'ambiguous', candidates: exact }

  if (t.length < 2) {
    const part = guests.filter((g) => tokens(g.name).includes(t[0]))
    return part.length > 0 ? { kind: 'ambiguous', candidates: part } : { kind: 'none' }
  }

  const tset = new Set(t)
  const loose = guests.filter((g) => {
    const gt = tokens(g.name)
    if (gt.length < 2) return false
    const gset = new Set(gt)
    return t.every((x) => gset.has(x)) || gt.every((x) => tset.has(x))
  })
  if (loose.length === 1) return { kind: 'match', guest: loose[0] }
  if (loose.length > 1) return { kind: 'ambiguous', candidates: loose }
  return { kind: 'none' }
}

/** Levenshtein distance, small strings only. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const up = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = up
    }
  }
  return prev[b.length]
}

/**
 * The few guests whose name is closest to `name`, for the planner's "is this the same person as ...?" helper
 * (a row added through the link that matched nobody, e.g. "Pepi" for "Josefa"). Scores each guest by how many
 * of the typed words appear in its name (a word counts when equal, or a prefix of, or within one typo of one of
 * its words), best first. Guests that share no word are left out.
 */
export function nearestNames<G extends { id: string; name: string }>(name: string, guests: G[], limit = 3): G[] {
  const t = tokens(name)
  if (t.length === 0) return []
  const self = [...t].sort().join(' ')
  const scored = guests
    .map((g) => {
      const gt = tokens(g.name)
      if ([...gt].sort().join(' ') === self) return { g, score: 0 }
      let score = 0
      for (const w of t) {
        if (gt.some((x) => x === w)) score += 2
        else if (w.length >= 3 && gt.some((x) => x.startsWith(w) || w.startsWith(x) && x.length >= 3 || editDistance(x, w) <= 1)) score += 1
      }
      return { g, score }
    })
    .filter((x) => x.score > 0)
  scored.sort((a, b) => b.score - a.score || a.g.name.localeCompare(b.g.name))
  return scored.slice(0, limit).map((x) => x.g)
}

// ── Dates ───────────────────────────────────────────────────────────────────

/** Today's calendar date in Madrid (YYYY-MM-DD), the same day the database uses for deadlines. */
export function madridToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

/** The last day to answer is still open: closed only AFTER the deadline date. */
export function rsvpOpen(deadline: string | null, today: string = madridToday()): boolean {
  return !deadline || today <= deadline
}

// ── Counts for the planner ──────────────────────────────────────────────────

export type RsvpGuestLike = {
  rsvp_status: RsvpStatus | null
  rsvp_needs_review: boolean
  dietary: string | null
  /** Why the row is flagged. A 'no_match' row is a person added through the link who is not on the list. */
  rsvp_review?: { reason: string }[]
  invitation_status?: 'invited' | 'rejected'
}

export type RsvpSummary = {
  total: number
  attending: number
  declined: number
  maybe: number
  pending: number
  needsReview: number
  /** Added through the link, not on the list, not yet cleared by the planner. They are counted above, and shown separately here. */
  pendingCompanions: number
  /** Attending or maybe guests who gave dietary needs. */
  dietaryAmongComing: number
}

export function rsvpSummary(all: RsvpGuestLike[]): RsvpSummary {
  // People the couple turned down are not part of the count.
  const guests = all.filter((g) => g.invitation_status !== 'rejected')
  const s: RsvpSummary = { total: guests.length, attending: 0, declined: 0, maybe: 0, pending: 0, needsReview: 0, pendingCompanions: 0, dietaryAmongComing: 0 }
  for (const g of guests) {
    if (g.rsvp_status === 'attending') s.attending++
    else if (g.rsvp_status === 'declined') s.declined++
    else if (g.rsvp_status === 'maybe') s.maybe++
    else s.pending++
    if (g.rsvp_needs_review) s.needsReview++
    if (g.rsvp_needs_review && g.rsvp_review?.some((r) => r.reason === 'no_match')) s.pendingCompanions++
    if ((g.rsvp_status === 'attending' || g.rsvp_status === 'maybe') && g.dietary && g.dietary.trim()) s.dietaryAmongComing++
  }
  return s
}

export function rsvpPath(token: string): string {
  return `/rsvp/${token}`
}
