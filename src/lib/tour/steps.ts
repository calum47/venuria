import type { PlannerRole } from '@/lib/supabase/plannerContext'
import type { Tr } from '@/i18n/types'

/**
 * What the tour needs to know to build its route.
 * `sample` is true only when the tour just created a practice project for a planner who had none:
 * only then are "do it yourself" steps interactive. On a planner's real project they are explained, never performed.
 */
export type TourCtx = { role: PlannerRole; projectId: string | null; sample: boolean }

/** What the planner has to do to finish an interactive step. */
export type TourAction = {
  /** object-placed: something new appears on the floor plan. guest-added: the project's guest count goes up. */
  until: 'object-placed' | 'guest-added'
  /**
   * The tour does it itself with a pretend cursor, so the planner sees how (see lib/tour/demo.ts):
   * place-table drags a table from the catalogue onto the map and picks the chairs; add-guest types a name and adds it.
   * If the demo can't run (e.g. no free spot on the map), the step falls back to asking the planner to try (`<id>Try`).
   */
  demo?: 'place-table' | 'add-guest'
}

export type TourStep = {
  id: string
  /** Route this step lives on, or null to skip the step (e.g. it needs a project and there is none). */
  path: (c: TourCtx) => string | null
  /** data-tour="…" value(s) to spotlight; several are spotlighted as one area. No target = a centred card. */
  target?: string | string[]
  /** With a target: show a centred card instead of skipping when the element isn't on the page. */
  centerIfMissing?: boolean
  /** Team roles that see this step. Default: all. */
  roles?: PlannerRole[]
  /** Interactive step: only on the sample project; elsewhere it is shown as a plain explanation. */
  action?: TourAction
  /** Only shown for the practice project the tour created. */
  sampleOnly?: boolean
  /** The practice project has its own wording for this step (e.g. to say the content is an example). */
  hasSampleBody?: boolean
}

/**
 * The words of a step live in messages (namespace "Tour"), under keys built from the step id:
 * `<id>Title`, `<id>Body`, `<id>Sample` (practice-project wording). Interactive steps on the practice project use
 * `<id>Demo` (one text for the whole step, while the tour shows how and after), or `<id>Try` when the demo couldn't run
 * and the planner does it themselves; steps without a demo use `<id>Try` then `<id>Done`.
 * Text format (see TourText in TourGuide): one paragraph per line, lines starting with "- " form a bullet list, **x** is bold.
 */
export function tourText(t: Tr, step: TourStep, opts: { sample: boolean; interactive: boolean; actionDone: boolean; demoFailed?: boolean }) {
  const title = t(`${step.id}Title`)
  if (opts.interactive && step.action) {
    const key = step.action.demo
      ? (opts.demoFailed && !opts.actionDone ? 'Try' : 'Demo')
      : (opts.actionDone ? 'Done' : 'Try')
    return { title, text: t(`${step.id}${key}`) }
  }
  if (opts.sample && step.hasSampleBody) return { title, text: t(`${step.id}Sample`) }
  return { title, text: t(`${step.id}Body`) }
}

const project = (rest = '') => (c: TourCtx) => (c.projectId ? `/planner/projects/${c.projectId}${rest}` : null)
const editor = (rest = '') => (c: TourCtx) => (c.projectId ? `/editor/${c.projectId}${rest}` : null)
const fixed = (p: string) => () => p

/**
 * The planner tour, in order. A step whose target isn't on screen (for example the catalogue
 * for a view-only project) is skipped, so the tour never points at something that isn't there.
 */
export const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome', path: fixed('/planner'), target: 'nav',
  },
  {
    id: 'newProject', path: fixed('/planner'), target: ['new-project', 'project-list'],
  },
  {
    id: 'hub', path: project(), target: 'project-nav',
    hasSampleBody: true,
  },
  {
    id: 'coupleAccess', path: project('/settings'), target: 'couple-access', centerIfMissing: true,
  },
  {
    id: 'placeTable', path: editor(), target: ['catalog', 'canvas'],
    action: { until: 'object-placed', demo: 'place-table' },
  },
  {
    id: 'editTables', path: editor(), target: 'canvas',
  },
  {
    id: 'autoArrange', path: editor(), target: 'auto-arrange',
  },
  {
    id: 'seatingZones', path: editor(), target: ['seating', 'zones'],
  },
  {
    id: 'guests', path: project('/guests'), target: ['guests-add', 'rsvp-panel'],
    action: { until: 'guest-added', demo: 'add-guest' },
  },
  {
    id: 'payments', path: project('/vendors'),
  },
  {
    id: 'timetable', path: project('/timetable'), target: 'timetable-grid', centerIfMissing: true,
    hasSampleBody: true,
  },
  {
    id: 'tasks', path: project('/tasks'), target: 'tasks-board', centerIfMissing: true,
  },
  {
    id: 'stock', path: fixed('/planner/stock'),
  },
  {
    id: 'settings', path: fixed('/planner/settings'), target: 'replay-tour', centerIfMissing: true,
  },
]

/** Fired by the Settings button; TourGuide (mounted in the root layout) listens for it. */
export const START_TOUR_EVENT = 'venuria:start-tour'
