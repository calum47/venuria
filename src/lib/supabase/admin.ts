import { createClient } from '@supabase/supabase-js'

/**
 * ⚠️ Service-role client: bypasses RLS. Import only in server code (route handlers, 'use server' actions,
 * async Server Components), never in a client component or anything bundled for the browser.
 */
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}
