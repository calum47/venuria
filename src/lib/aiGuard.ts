import type { SupabaseClient } from '@supabase/supabase-js'
import { resolveUserRoles, type AuthRole } from '@/lib/supabase/role'

/**
 * Server-only gate for the routes that call the Anthropic API (they spend Venuria's credit).
 * 1. The signed-in login must hold one of `allowed` roles (admin always passes). Couples, venues and logins with no
 *    Venuria role are refused, so they cannot run up the bill.
 * 2. A daily cap per login (migration 092, `ai_use_take`). Until 092 is applied the function does not exist and the
 *    cap is skipped, so this file can ship before the migration.
 */

export const AI_DAILY_LIMIT = 100

export type AiGateResult = { ok: true } | { ok: false; status: 403 | 429 | 503; code: 'forbidden' | 'daily_limit' | 'unavailable' }

export async function aiGate(supabase: SupabaseClient, userId: string, allowed: Exclude<AuthRole, null>[], kind: string): Promise<AiGateResult> {
  const roles = await resolveUserRoles(supabase, userId)
  if (!roles.some((r) => r === 'admin' || (r !== null && allowed.includes(r)))) return { ok: false, status: 403, code: 'forbidden' }

  const { data, error } = await supabase.rpc('ai_use_take', { p_kind: kind })
  if (error) {
    // PGRST202 = function not in the schema cache (092 not applied yet): no cap for now.
    if (error.code === 'PGRST202' || error.code === '42883') return { ok: true }
    return { ok: false, status: 503, code: 'unavailable' }
  }
  return data === true ? { ok: true } : { ok: false, status: 429, code: 'daily_limit' }
}

/** Message key in the `Errors` namespace for each refusal. */
export const AI_MSG = { forbidden: 'aiNotAllowed', daily_limit: 'aiDailyLimit', unavailable: 'aiUnavailable' } as const
