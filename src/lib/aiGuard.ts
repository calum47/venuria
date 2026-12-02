import type { SupabaseClient } from '@supabase/supabase-js'
import { resolveUserRoles, type AuthRole } from '@/lib/supabase/role'

/**
 * Server-only gate for the routes that call the Anthropic API (they spend Venuria's credit).
 * The signed-in login must hold one of `allowed` roles (admin always passes). Couples, venues and logins with no
 * Venuria role are refused. No daily cap (decided 3 Dec 2026).
 */

export type AiGateResult = { ok: true } | { ok: false; status: 403; code: 'forbidden' }

export async function aiGate(supabase: SupabaseClient, userId: string, allowed: Exclude<AuthRole, null>[]): Promise<AiGateResult> {
  const roles = await resolveUserRoles(supabase, userId)
  if (!roles.some((r) => r === 'admin' || (r !== null && allowed.includes(r)))) return { ok: false, status: 403, code: 'forbidden' }
  return { ok: true }
}

/** Message key in the `Errors` namespace for each refusal. */
export const AI_MSG = { forbidden: 'aiNotAllowed' } as const
