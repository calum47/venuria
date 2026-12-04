// Server only: builds each role's "Getting started" steps from real data (see lib/gettingStarted.ts).
import type { SupabaseClient } from '@supabase/supabase-js'
import type { PlannerContext } from '@/lib/supabase/plannerContext'
import type { DbRoom } from '@/types/db'
import type { GuideRoleState, GuideStep } from '@/lib/gettingStarted'

const opened = (s: GuideRoleState, key: string) => (s.opened ?? []).includes(key)

async function hasRows(q: PromiseLike<{ count: number | null; error: unknown }>): Promise<boolean> {
  const { count, error } = await q
  if (error) console.error('Getting started: count failed:', error)
  return (count ?? 0) > 0
}

/**
 * Planner: from a first wedding to sharing it with the couple, in the order the work is usually done.
 * Only projects the planner created or is assigned to count, so a new member of a busy team doesn't find
 * their guide already ticked by other people's work. Steps link into their most recent such project.
 */
export async function plannerGuide(supabase: SupabaseClient, ctx: PlannerContext): Promise<GuideStep[]> {
  const me = ctx.planner.id
  const [{ data: assigned }, { data: created }] = await Promise.all([
    supabase.from('project_assignees').select('project_id').eq('planner_id', me),
    supabase.from('projects').select('id').eq('planner_id', me),
  ])
  const ids = [...new Set([...(assigned ?? []).map((r) => r.project_id as string), ...(created ?? []).map((r) => r.id as string)])]

  const none = Promise.resolve(false)
  const any = (table: string, col = 'id') =>
    ids.length === 0 ? none : hasRows(supabase.from(table).select(col, { count: 'exact', head: true }).in('project_id', ids))

  const [latestRes, plan, guests, timetable, rsvp, couple, team] = await Promise.all([
    ids.length === 0
      ? Promise.resolve({ data: null })
      : supabase.from('projects').select('id').in('id', ids).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    any('layout_objects'),
    any('guests'),
    any('timetable_blocks'),
    ids.length === 0 ? none : hasRows(supabase.from('project_rsvp').select('project_id', { count: 'exact', head: true }).in('project_id', ids).eq('enabled', true)),
    any('couple_accounts', 'project_id'),
    ctx.planner.role !== 'manager'
      ? none
      : Promise.all([
          hasRows(supabase.from('planners').select('id', { count: 'exact', head: true }).eq('team_id', ctx.team.id).neq('id', me)),
          hasRows(supabase.from('team_invites').select('id', { count: 'exact', head: true }).eq('team_id', ctx.team.id)),
        ]).then(([a, b]) => a || b),
  ])
  const pid = (latestRes.data as { id: string } | null)?.id ?? null
  const inProject = (path: string) => (pid ? path.replace(':id', pid) : null)

  const steps: GuideStep[] = [
    { key: 'project', href: '/planner#new-project', done: ids.length > 0 },
    { key: 'plan', href: inProject('/editor/:id'), done: plan },
    { key: 'guests', href: inProject('/planner/projects/:id/guests'), done: guests },
    { key: 'timetable', href: inProject('/planner/projects/:id/timetable'), done: timetable },
    { key: 'rsvp', href: inProject('/planner/projects/:id/rsvp'), done: rsvp },
    { key: 'couple', href: inProject('/planner/projects/:id/settings#couple-access'), done: couple },
  ]
  if (ctx.planner.role === 'manager') steps.push({ key: 'team', href: '/planner/settings#team', done: team })
  return steps
}

/** Vendor / rental company: be reachable, list what you sell and rent, then where the work arrives. */
export async function vendorGuide(
  supabase: SupabaseClient,
  companyId: string,
  hasStock: boolean,
  stockTeamId: string | null,
  state: GuideRoleState,
): Promise<GuideStep[]> {
  const [{ data: co }, stock, products] = await Promise.all([
    supabase.from('rental_companies').select('phone, contact_email').eq('id', companyId).maybeSingle(),
    hasStock
      ? hasRows(supabase.from('catalog_item_stock').select('id', { count: 'exact', head: true }).eq('owner_type', 'rental_company').eq('owner_id', companyId).gt('quantity', 0))
      : Promise.resolve(false),
    stockTeamId ? hasRows(supabase.from('stock_items').select('id', { count: 'exact', head: true }).eq('team_id', stockTeamId)) : Promise.resolve(false),
  ])
  const steps: GuideStep[] = [{ key: 'profile', href: '/rental/settings', done: !!(co?.phone && co?.contact_email) }]
  if (hasStock) steps.push({ key: 'stock', href: '/rental/furniture', done: stock })
  steps.push(
    { key: 'products', href: '/rental/stock', done: products },
    { key: 'weddings', href: '/rental/projects', done: opened(state, 'weddings'), doneOnOpen: true },
    { key: 'requests', href: '/rental/requests', done: opened(state, 'requests'), doneOnOpen: true },
  )
  return steps
}

/** Venue manager: everything a planner's editor needs from the venue lives on the areas. */
export function venueGuide(rooms: DbRoom[]): GuideStep[] {
  return [
    { key: 'area', href: '#venue-areas', done: rooms.length > 0 },
    { key: 'floorPlan', href: '#venue-areas', done: rooms.some((r) => !!r.floor_plan_image_url || (r.floor_polygon?.length ?? 0) >= 3) },
    { key: 'capacity', href: '#venue-areas', done: rooms.some((r) => r.capacity_seated !== null || r.capacity_standing !== null) },
  ]
}

/** Couple: a first look round their area. Uses the service-role client, scoped to their one project. */
export async function coupleGuide(admin: SupabaseClient, projectId: string, state: GuideRoleState): Promise<GuideStep[]> {
  const inspo = await hasRows(
    admin.from('inspo_images').select('id', { count: 'exact', head: true }).eq('project_id', projectId).eq('uploaded_by_couple', true),
  )
  const visit = (key: string, href: string): GuideStep => ({ key, href, done: opened(state, key), doneOnOpen: true })
  return [
    visit('guests', '/client/guests'),
    visit('seating', '/client/seating'),
    visit('timetable', '/client/timetable'),
    { key: 'inspo', href: '/client/inspo', done: inspo },
    visit('documents', '/client/documents'),
  ]
}
