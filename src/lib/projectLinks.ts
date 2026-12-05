/** Links with an optional password: on a vendor's page (migration 104; 097 was per project). Safe for the browser: no secrets here. */

/** What the browser gets for a link. The password itself is fetched only on "show" or "copy". */
export type LinkItem = {
  id: string
  label: string
  url: string
  shared: boolean
  hasPassword: boolean
}

export const MAX_LINK_LABEL = 120
export const MAX_LINK_PASSWORD = 500

/** "example.com/x" → "https://example.com/x". Null when it isn't a usable http(s) address. */
export function normaliseUrl(input: string): string | null {
  const raw = input.trim()
  if (!raw || /\s/.test(raw)) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (!u.hostname.includes('.') && u.hostname !== 'localhost') return null
    return u.toString().length > 2000 ? null : u.toString()
  } catch {
    return null
  }
}

/** The short form shown under a link's name: host plus path, no scheme or "www.". */
export function displayUrl(url: string): string {
  try {
    const u = new URL(url)
    const path = u.pathname === '/' ? '' : u.pathname
    return `${u.hostname.replace(/^www\./, '')}${path}`
  } catch {
    return url
  }
}
