/**
 * "Page map": a planner presses ? (top right, or the ? key) and the page they are on is labelled in place:
 * every key area is outlined and numbered, with a short legend beside it. Nothing is added to the pages themselves
 * except a `data-guide` attribute on the areas worth explaining; the map is drawn over the page and gone with one click.
 *
 * - A page shows the ? button only when it has at least one `data-guide` area.
 * - `data-guide-start` marks the one area to begin with on an empty page (e.g. "New project" with no projects yet).
 * - Which pages have been looked at is kept in this browser (localStorage); the map opens by itself only once,
 *   on the first mapped page a planner ever opens. After that a dot on ? marks pages not looked at yet.
 */

/** Every area a page can label. Each key has `<key>Title` and `<key>Text` in the `PageMap` messages. */
export const PAGE_MAP_KEYS = [
  // Planner home
  'nav',
  'newProject',
  'timeline',
  'attention',
  'projects',
  'homePayments',
  // Project hub
  'hubPlan',
  'hubTimetable',
  'hubPayments',
  'hubGuests',
  'hubMore',
  'hubAreas',
  'hubVendors',
  'hubCouple',
  // Plan editor
  'edCatalog',
  'edRooms',
  'edCapacity',
  'edArrange',
  'edSeating',
  'edZones',
  'edSummary',
  'edCanvas',
  // Guests
  'gTabs',
  'gCards',
  'gAdd',
  'gList',
  // Timetable
  'ttDays',
  'ttAdd',
  'ttGrid',
  // Documents & payments
  'payTabs',
  'payTotals',
  'payAdd',
  'payList',
] as const

export type PageMapKey = (typeof PAGE_MAP_KEYS)[number]

export const isPageMapKey = (s: string | undefined): s is PageMapKey => !!s && (PAGE_MAP_KEYS as readonly string[]).includes(s)

/** Props to spread on an element: `<section {...guide('projects')}>`. `start` = "Start here" on this page. */
export function guide(key: PageMapKey, start = false): { 'data-guide': PageMapKey; 'data-guide-start'?: '' } {
  return start ? { 'data-guide': key, 'data-guide-start': '' } : { 'data-guide': key }
}

const STORAGE_KEY = 'venuria.pageMap.seen.v1'

/** One id per kind of page: project ids are replaced, so "the hub" is one page whatever the project. */
export function pageMapId(pathname: string): string {
  return pathname.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
}

export function readSeen(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function markSeen(id: string): string[] {
  const seen = readSeen()
  if (seen.includes(id)) return seen
  const next = [...seen, id]
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Private mode or storage full: the map still works, it just can't remember.
  }
  return next
}
