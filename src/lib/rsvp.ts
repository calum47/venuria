/** RSVP helpers: name matching and counts. Pure, no I/O. */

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
 * Finds the guest a typed name refers to: same name ignoring case, accents and word order, or one name
 * containing the other (shorter side at least two words). A single word is never a loose match; it is
 * 'ambiguous' if it is part of any name. One candidate = match, several = ambiguous.
 */
export function matchGuest<G extends { id: string; name: string }>(typed: string, guests: G[]): MatchResult<G> {
  const typedWords = tokens(typed)
  if (typedWords.length === 0) return { kind: 'none' }
  const sortedKey = [...typedWords].sort().join(' ')

  const exact = guests.filter((g) => [...tokens(g.name)].sort().join(' ') === sortedKey)
  if (exact.length === 1) return { kind: 'match', guest: exact[0] }
  if (exact.length > 1) return { kind: 'ambiguous', candidates: exact }

  if (typedWords.length < 2) {
    const part = guests.filter((g) => tokens(g.name).includes(typedWords[0]))
    return part.length > 0 ? { kind: 'ambiguous', candidates: part } : { kind: 'none' }
  }

  const typedSet = new Set(typedWords)
  const loose = guests.filter((g) => {
    const guestWords = tokens(g.name)
    if (guestWords.length < 2) return false
    const guestSet = new Set(guestWords)
    return typedWords.every((x) => guestSet.has(x)) || guestWords.every((x) => typedSet.has(x))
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

/** Up to `limit` guests with the closest names, for the "same person?" helper. A word counts if equal, a prefix, or one typo away. */
export function nearestNames<G extends { id: string; name: string }>(name: string, guests: G[], limit = 3): G[] {
  const typedWords = tokens(name)
  if (typedWords.length === 0) return []
  const self = [...typedWords].sort().join(' ')
  const scored = guests
    .map((g) => {
      const guestWords = tokens(g.name)
      if ([...guestWords].sort().join(' ') === self) return { g, score: 0 }
      let score = 0
      for (const w of typedWords) {
        if (guestWords.some((x) => x === w)) score += 2
        else if (w.length >= 3 && guestWords.some((x) => x.startsWith(w) || w.startsWith(x) && x.length >= 3 || editDistance(x, w) <= 1)) score += 1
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
