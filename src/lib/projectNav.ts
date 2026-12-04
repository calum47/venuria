import type { HubIconName } from '@/components/brand/HubIcon'

/** One entry of a project's sidebar. `also` = other paths that light the same entry (a tab or view of it). */
export type ProjectSection = {
  key: 'overview' | 'floorPlan' | 'furniture' | 'guests' | 'rsvpPage' | 'timetable' | 'vendors' | 'money' | 'tasks' | 'inspo' | 'settings'
  icon: HubIconName
  href: (projectId: string) => string
  also?: string[]
  /** Indented under the entry above it. */
  sub?: boolean
  /** Hidden for view-only access (a Member on a Public project they are not assigned to). */
  editOnly?: boolean
}

const p = (rest: string) => (id: string) => `/planner/projects/${id}${rest}`

/**
 * The project's sections, in sidebar order. Every project page and the editor's rail read this list,
 * so a section is one click from any other.
 */
export const PROJECT_SECTIONS: ProjectSection[] = [
  { key: 'overview', icon: 'overview', href: p('') },
  { key: 'floorPlan', icon: 'editor', href: (id) => `/editor/${id}` },
  { key: 'furniture', icon: 'summary', href: p('/furniture'), sub: true },
  { key: 'guests', icon: 'guests', href: p('/guests'), also: ['/diets'] },
  { key: 'rsvpPage', icon: 'rsvp', href: p('/rsvp') },
  { key: 'timetable', icon: 'timetable', href: p('/timetable'), also: ['/rundown', '/live'] },
  { key: 'vendors', icon: 'vendors', href: p('/vendors'), editOnly: true },
  { key: 'money', icon: 'money', href: p('/payments'), also: ['/budget'], editOnly: true },
  { key: 'tasks', icon: 'tasks', href: p('/tasks') },
  { key: 'inspo', icon: 'inspo', href: p('/inspo') },
  { key: 'settings', icon: 'settings', href: p('/settings'), editOnly: true },
]

/** Which section a pathname belongs to (the most specific match). */
export function activeSection(pathname: string, projectId: string): ProjectSection['key'] | null {
  if (pathname.startsWith(`/editor/${projectId}`)) return 'floorPlan'
  const base = `/planner/projects/${projectId}`
  if (!pathname.startsWith(base)) return null
  const rest = pathname.slice(base.length)
  if (rest === '' || rest === '/') return 'overview'
  for (const s of PROJECT_SECTIONS) {
    const own = s.href(projectId).slice(base.length)
    if (own && (rest === own || rest.startsWith(`${own}/`))) return s.key
    if (s.also?.some((a) => rest === a || rest.startsWith(`${a}/`))) return s.key
  }
  return null
}

/** Cookie the project layout reads, so a collapsed sidebar renders collapsed from the first paint. */
export const SIDEBAR_COOKIE = 'pnav'
