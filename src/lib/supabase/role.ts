import type { SupabaseClient } from '@supabase/supabase-js'

export type AuthRole = 'admin' | 'venue' | 'rental' | 'planner' | 'client' | null

/**
 * Finds a login's role by checking admins, venue_managers, planners, rental_managers, couple_accounts (in that order; the first
 * match wins, so an admin linked elsewhere opens as admin). Works with the browser or a request-scoped server client;
 * relies on RLS letting a user read their own row in each table.
 */
export async function resolveUserRoles(supabase: SupabaseClient, userId: string): Promise<AuthRole[]> {
  const has = async (table: string, key = 'id') => {
    const { data } = await supabase.from(table).select(key).eq('user_id', userId).maybeSingle()
    return !!data
  }
  const [admin, venue, planner, rental, client] = await Promise.all([
    has('admins'),
    has('venue_managers'),
    has('planners'),
    has('rental_managers'),
    // A couple's joint login (migration 078); 'client' is the couple role.
    has('couple_accounts', 'user_id'),
  ])
  const roles: AuthRole[] = []
  if (admin) roles.push('admin')
  if (venue) roles.push('venue')
  // A planner who is also a Vendor (a rental company manager) opens as the planner and switches to Vendor from the nav.
  if (planner) roles.push('planner')
  if (rental) roles.push('rental')
  if (client) roles.push('client')
  return roles
}

const HOME: Record<Exclude<AuthRole, null>, string> = {
  admin: '/admin',
  venue: '/venue',
  planner: '/planner',
  rental: '/rental',
  client: '/client',
}

/** The role a login opens as (first in priority), plus where that role lives. Everyone's roles: resolveUserRoles. */
export async function resolveUserRole(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ role: AuthRole; redirectPath: string }> {
  const [role] = await resolveUserRoles(supabase, userId)
  if (!role) return { role: null, redirectPath: '/login' }
  return { role, redirectPath: HOME[role] }
}
