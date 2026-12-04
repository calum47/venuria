/**
 * "Getting started": a short, role-specific list of first steps shown on each role's home page.
 *
 * Why a checklist and not a walkthrough: steps tick themselves off from the account's real data (a project
 * exists, guests were added…), so the guide always says what is actually left to do, never runs over the page,
 * and can be picked up again on any visit. Steps with nothing to detect tick when their link is opened.
 *
 * State lives in auth user_metadata under one key, per role (a dual Planner/Vendor login has two guides).
 * Shared by server and client: no server-only imports here.
 */
export const GUIDE_META_KEY = 'getting_started'

export type GuideRole = 'planner' | 'vendor' | 'couple' | 'venue'

export type GuideRoleState = {
  /** "Hide guide" was chosen. Planners can bring it back from Settings. */
  hidden?: boolean
  /** Folded to its one-line bar. */
  collapsed?: boolean
  /** Step keys whose link was opened (for steps with no data to check). */
  opened?: string[]
  /**
   * Step keys that were ever done. A step never unticks: deleting the guests or the project
   * afterwards keeps it done (Calum, Dec 2026).
   */
  done?: string[]
}

export type GuideState = Partial<Record<GuideRole, GuideRoleState>>

export type GuideStep = {
  key: string
  /** Destination; null = not reachable yet (shown with `blockedReason`). */
  href: string | null
  done: boolean
  /** Ticks when its link is opened, instead of from data. */
  doneOnOpen?: boolean
}

export function readGuideState(meta: Record<string, unknown> | undefined | null): GuideState {
  const raw = meta?.[GUIDE_META_KEY]
  return raw && typeof raw === 'object' ? (raw as GuideState) : {}
}

export function roleState(meta: Record<string, unknown> | undefined | null, role: GuideRole): GuideRoleState {
  return readGuideState(meta)[role] ?? {}
}
