import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from '@supabase/ssr'
import { REMEMBER_COOKIE, rememberAwareOptions } from './rememberMe'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// Browser client from @supabase/ssr: the session lives in cookies, so server code sees it too.
// Custom cookie handlers let "remember me" pick persistent or session-only cookies (see rememberMe.ts);
// the marker is read on every write, so a change at login applies without recreating this client.
export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey, {
  cookies: {
    getAll() {
      if (typeof document === 'undefined') return []
      return parseCookieHeader(document.cookie).map(({ name, value }) => ({ name, value: value ?? '' }))
    },
    setAll(cookiesToSet) {
      if (typeof document === 'undefined') return
      const remembered = parseCookieHeader(document.cookie).some((c) => c.name === REMEMBER_COOKIE && c.value === '1')
      for (const { name, value, options } of cookiesToSet) {
        document.cookie = serializeCookieHeader(name, value, rememberAwareOptions(options, remembered))
      }
    },
  },
})
