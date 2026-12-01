import type { CookieOptions } from '@supabase/ssr'

/**
 * "Remember me": with it unchecked, auth cookies must be session-only. The login form sets a persistent marker cookie
 * when checked; every place that writes auth cookies passes its options through `rememberAwareOptions`, which strips
 * max-age/expires when the marker is absent. Deletions (max-age 0) are left alone so sign-out works.
 */
export const REMEMBER_COOKIE = 'venuria_remember'
export const REMEMBER_COOKIE_MAX_AGE = 60 * 60 * 24 * 400 // browsers cap at ~400 days anyway

export function rememberAwareOptions(options: CookieOptions | undefined, remembered: boolean): CookieOptions {
  const opts: CookieOptions = { ...(options ?? {}) }
  if (remembered) return opts
  if (opts.maxAge === 0) return opts // a deletion — keep it a deletion
  delete opts.maxAge
  delete opts.expires
  return opts
}
