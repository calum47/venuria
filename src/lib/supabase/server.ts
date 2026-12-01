import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { REMEMBER_COOKIE, rememberAwareOptions } from './rememberMe'

/** Server client for Server Components and route handlers; reads the session from cookies. Create it per request, never cache. */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            const remembered = cookieStore.get(REMEMBER_COOKIE)?.value === '1'
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, rememberAwareOptions(options, remembered)),
            )
          } catch {
            // Called from a Server Component that can't set cookies directly.
            // Safe to ignore as long as middleware.ts is refreshing sessions.
          }
        },
      },
    },
  )
}
