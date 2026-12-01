// Couple accounts (migration 078): one joint login per project, signing in with a username.
// Supabase Auth needs an email, so each username maps to a hidden address on a domain Venuria
// controls and never receives mail on. Safe on client and server.

export const COUPLE_EMAIL_DOMAIN = 'clients.venuria.app'

/** 3–40 letters, numbers, dot, dash or underscore, e.g. ChloeLuke210527. */
export const USERNAME_RE = /^[A-Za-z0-9._-]{3,40}$/

export const isUsername = (s: string) => USERNAME_RE.test(s.trim())

/** What sign-in sends to Supabase: an email as typed, or a couple username turned into its hidden address. */
export function loginEmail(typed: string): string {
  const v = typed.trim()
  return v.includes('@') ? v : `${v.toLowerCase()}@${COUPLE_EMAIL_DOMAIN}`
}

/** How long a "set your password" link stays valid. */
export const COUPLE_LINK_DAYS = 7
