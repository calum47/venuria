const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'

/** The project pages the project switcher can return to: every section of the project layout, and the editor. */
const PROJECT_PAGE = new RegExp(
  `^/(?:planner/projects/(${UUID})(?:/(?:guests|rsvp|diets|payments|budget|vendors|timetable|rundown|live|tasks|inspo|furniture|settings))?|editor/(${UUID}))$`,
  'i',
)

/** Which project a pathname belongs to, if it is one of the pages above; otherwise null. */
export function projectPageOf(pathname: string): { projectId: string; path: string } | null {
  const m = PROJECT_PAGE.exec(pathname)
  if (!m) return null
  return { projectId: (m[1] ?? m[2]).toLowerCase(), path: pathname }
}

/** Where "Last project" goes. The stored path is user-writable, so it is used only if it is a known project page of the stored project; else the hub. */
export function lastPageHref(projectId: string, storedPath: string | null): string {
  const hub = `/planner/projects/${projectId}`
  if (!storedPath) return hub
  const page = projectPageOf(storedPath)
  return page && page.projectId === projectId.toLowerCase() ? storedPath : hub
}
