import { cache } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from './server'

export type PlannerRole = 'manager' | 'lead' | 'member'

export type PlannerContext = {
  userId: string
  email: string | null
  planner: { id: string; name: string; plannerCode: string | null; role: PlannerRole; teamId: string }
  team: { id: string; name: string; currency: string; companyName: string | null; contactEmail: string | null }
  /** Set when this login is also a Vendor (a rental company manager): the company to switch to. */
  vendor: { companyName: string } | null
  /** This login manages a company that has the Vendor tag (even without Vendor stock): it can be added to projects. */
  vendorTag: boolean
}

/**
 * What the planner shell (nav, My Team, Settings) needs about the signed-in planner, in one round of queries.
 * Server-side; pass the request-scoped client. Null if the login has no planner row.
 */
// The client argument is kept so existing callers compile; the cached loader makes its own request-scoped client.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function getPlannerContext(_supabase?: SupabaseClient): Promise<PlannerContext | null> {
  return loadPlannerContext()
}

/** One lookup per request: the planner layout and the page both ask, React's cache() answers the second from the first. */
const loadPlannerContext = cache(async (): Promise<PlannerContext | null> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  // The two lookups don't depend on each other: one round trip instead of two.
  const [{ data: planner }, { data: vendorRow }] = await Promise.all([
    supabase
      .from('planners')
      .select('id, name, planner_code, role, team_id, teams(id, name, currency, company_name, contact_email)')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase.from('rental_managers').select('rental_companies(name, is_vendor, has_vendor_stock)').eq('user_id', user.id).maybeSingle(),
  ])
  if (!planner) return null

  const t = planner.teams as unknown as { id: string; name: string; currency: string; company_name: string | null; contact_email: string | null } | null
  if (!t) return null
  const team = { id: t.id, name: t.name, currency: t.currency, companyName: t.company_name, contactEmail: t.contact_email }

  const vendorCo = (vendorRow as { rental_companies: { name: string; is_vendor: boolean; has_vendor_stock: boolean } | null } | null)?.rental_companies
  const vendorCompany = vendorCo?.name

  return {
    userId: user.id,
    email: user.email ?? null,
    planner: {
      id: planner.id,
      name: planner.name,
      plannerCode: planner.planner_code,
      role: planner.role as PlannerRole,
      teamId: planner.team_id,
    },
    team,
    // The Planner ⇄ Vendor switch and the Vendor page exist only for a vendor with Vendor stock switched on
    // (admin → Vendor access). A tag-only vendor is a plain planner here: nothing to switch to.
    vendorTag: !!vendorRow && vendorCo?.is_vendor !== false,
    // Every vendor has a vendor side now (migration 099); Furniture to rent only adds the Furniture page there.
    vendor: vendorRow && vendorCo?.is_vendor !== false ? { companyName: vendorCompany ?? 'Vendor' } : null,
  }
})
