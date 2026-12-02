// Diet counter (migration 077): pure helpers shared by the page and the API route.

export type DietRow = {
  id: string
  name: string
  dietary: string | null
  rsvp_status: string | null
  invitation_status: string | null
  age_group?: string | null
  diet_ai: string | null
  diet_ai_source: string | null
  diet_planner: string | null
  diet_planner_source: string | null
}

/** Guests whose dietary answer counts: something written, not declined, not turned down by the couple. */
export function countable(g: Pick<DietRow, 'dietary' | 'rsvp_status' | 'invitation_status'>): boolean {
  return !!g.dietary?.trim() && g.rsvp_status !== 'declined' && g.invitation_status !== 'rejected'
}

/** The answer has never been read, or the guest changed it since it was read. */
export const needsReading = (g: DietRow) => countable(g) && (g.diet_ai_source ?? null) !== g.dietary!.trim()

/** The planner corrected this row, and the guest changed their answer after that. */
export const changedSinceReview = (g: DietRow) => countable(g) && g.diet_planner !== null && (g.diet_planner_source ?? null) !== g.dietary!.trim()

/** What counts for a guest: the planner's correction, else the AI reading. */
export const effective = (g: DietRow): string | null => g.diet_planner ?? g.diet_ai

/** "Vegetarian; Nut allergy" → ["Vegetarian", "Nut allergy"]; "None" means no restriction. */
export function splitLabels(text: string | null): string[] {
  return (text ?? '')
    .split(/[;,\n]/)
    .map((s) => s.trim())
    .filter((s) => s && s.toLowerCase() !== 'none')
}

/** Count per label (case-insensitive, first spelling kept), biggest first. One guest may count in several labels. */
export function dietCounts(rows: DietRow[]): { label: string; count: number }[] {
  const counts = new Map<string, { label: string; count: number }>()
  for (const g of rows) {
    if (!countable(g)) continue
    for (const label of new Set(splitLabels(effective(g)).map((l) => l))) {
      const key = label.toLowerCase()
      const c = counts.get(key) ?? { label, count: 0 }
      c.count += 1
      counts.set(key, c)
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

export type Headcount = {
  /** Everyone still expected: not declined, not turned down. */
  expected: number
  byAge: { adult: number; teen: number; child: number; baby: number }
  attending: number
  maybe: number
  noAnswer: number
  declined: number
  /** Expected guests with at least one dietary label (excluding "None"). */
  withNeeds: number
}

/** The numbers a caterer asks for first: how many people, by age group and by RSVP answer. */
export function headcount(rows: DietRow[]): Headcount {
  const invited = rows.filter((g) => g.invitation_status !== 'rejected')
  const expected = invited.filter((g) => g.rsvp_status !== 'declined')
  const byAge = { adult: 0, teen: 0, child: 0, baby: 0 }
  for (const g of expected) {
    const a = (g.age_group ?? 'adult') as keyof typeof byAge
    byAge[a in byAge ? a : 'adult'] += 1
  }
  return {
    expected: expected.length,
    byAge,
    attending: expected.filter((g) => g.rsvp_status === 'attending').length,
    maybe: expected.filter((g) => g.rsvp_status === 'maybe').length,
    noAnswer: expected.filter((g) => g.rsvp_status === null).length,
    declined: invited.filter((g) => g.rsvp_status === 'declined').length,
    withNeeds: expected.filter((g) => countable(g) && splitLabels(effective(g)).length > 0).length,
  }
}

/** Staff (migration 088) count like attending adults: they eat, and their dietary needs count. */
export function staffToDietRow(s: { id: string; name: string; dietary: string | null; diet_ai: string | null; diet_ai_source: string | null; diet_planner: string | null; diet_planner_source: string | null }): DietRow {
  return { ...s, rsvp_status: 'attending', invitation_status: 'invited', age_group: 'adult' }
}
