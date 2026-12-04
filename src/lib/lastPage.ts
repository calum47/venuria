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
