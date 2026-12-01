/**
 * Helpers for the RSVP page inside an <iframe> on a planner's website. A cross-domain page can't be measured by its host,
 * so the RSVP page sends the host its height (and a scroll target) via window.postMessage; the host should check the origin is venuria.app.
 * Only numbers are sent. Messages to the parent:
 *   { type: 'venuria-rsvp-height', height }  content height in px
 *   { type: 'venuria-rsvp-scroll', top }     scroll the host so this y offset (px, in the frame) is visible
 * Optional, from the parent: { type: 'venuria-rsvp-ping' } makes the page resend its height. Does nothing outside an iframe.
 */

export const EMBED_HEIGHT_MESSAGE = 'venuria-rsvp-height'
export const EMBED_SCROLL_MESSAGE = 'venuria-rsvp-scroll'
export const EMBED_PING_MESSAGE = 'venuria-rsvp-ping'

/** True when this page is running inside an iframe. Reading window.top can throw in some browsers, which also means "framed". */
export function isEmbedded(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

/** Ask the host page to scroll to `el` (the form), e.g. when the guest moves to the next step. No-op outside an iframe. */
export function notifyEmbedScroll(el: HTMLElement | null): void {
  if (!isEmbedded()) return
  const top = el ? Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY)) : 0
  window.parent.postMessage({ type: EMBED_SCROLL_MESSAGE, top }, '*')
}
