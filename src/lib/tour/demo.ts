import { tourBridge } from './bridge'

/**
 * The tour's demos: a pretend cursor does the step on screen so the planner sees how it's done.
 * Everything it "does" goes through the app's real code: the table is placed through the same function a drop uses
 * and its chairs are chosen with a real click on the real popup button; the guest is typed into the real field and
 * added with a real click on "Add guest". Only run on the tour's practice project (see TourGuide).
 *
 * Each demo resolves true when it got to the end, false when it couldn't (the tour then asks the planner to try).
 * Aborting (tour moved on or closed) removes the cursor and stops between moves.
 */
export type DemoKind = 'place-table' | 'add-guest'

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

class Aborted extends Error {}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new Aborted())
    const timer = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => { window.clearTimeout(timer); reject(new Aborted()) }, { once: true })
  })
}

/** Waits until `find` returns something (checked every 100 ms), or null after `ms`. */
async function waitFor<T>(find: () => T | null | undefined, ms: number, signal: AbortSignal): Promise<T | null> {
  const end = Date.now() + ms
  for (;;) {
    const found = find()
    if (found) return found
    if (Date.now() > end) return null
    await wait(100, signal)
  }
}

const centre = (el: Element) => {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}

/** The pretend cursor: an arrow drawn above everything, never catching clicks. Can carry a label (the item being dragged). */
class Cursor {
  private el: HTMLDivElement
  private label: HTMLDivElement
  private x: number
  private y: number

  constructor(x: number, y: number, private signal: AbortSignal) {
    this.x = x
    this.y = y
    this.el = document.createElement('div')
    this.el.setAttribute('aria-hidden', 'true')
    Object.assign(this.el.style, {
      position: 'fixed', left: '0', top: '0', zIndex: '80', pointerEvents: 'none',
      transform: `translate(${x}px, ${y}px)`, opacity: '0', transition: 'opacity 200ms',
    })
    this.el.innerHTML =
      '<svg width="22" height="26" viewBox="0 0 22 26" style="display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))">' +
      '<path d="M2 2 L2 21 L7.5 16 L11 24 L14.5 22.5 L11 14.8 L18 14.8 Z" fill="#111827" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    this.label = document.createElement('div')
    Object.assign(this.label.style, {
      position: 'absolute', left: '16px', top: '20px', whiteSpace: 'nowrap', display: 'none',
      padding: '4px 8px', borderRadius: '8px', border: '1px solid #60a5fa', background: 'rgba(239,246,255,.95)',
      font: '500 12px system-ui, sans-serif', color: '#1f2937', boxShadow: '0 4px 10px rgba(0,0,0,.15)',
    })
    this.el.appendChild(this.label)
    document.body.appendChild(this.el)
    requestAnimationFrame(() => { this.el.style.opacity = '1' })
  }

  async moveTo(x: number, y: number, ms = 750) {
    if (this.signal.aborted) throw new Aborted()
    const anim = this.el.animate(
      [{ transform: `translate(${this.x}px, ${this.y}px)` }, { transform: `translate(${x}px, ${y}px)` }],
      { duration: reducedMotion() ? 0 : ms, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' },
    )
    this.x = x
    this.y = y
    const onAbort = () => anim.cancel()
    this.signal.addEventListener('abort', onAbort, { once: true })
    try { await anim.finished } catch { /* cancelled */ }
    this.signal.removeEventListener('abort', onAbort)
    if (this.signal.aborted) throw new Aborted()
  }

  /** A ring pulses under the cursor tip, so the planner sees the click. */
  async press() {
    const ring = document.createElement('div')
    Object.assign(ring.style, {
      position: 'fixed', left: `${this.x - 14}px`, top: `${this.y - 14}px`, width: '28px', height: '28px', zIndex: '79',
      borderRadius: '9999px', border: '2px solid #2563eb', pointerEvents: 'none',
    })
    document.body.appendChild(ring)
    ring.animate([{ transform: 'scale(.4)', opacity: 1 }, { transform: 'scale(1.3)', opacity: 0 }], { duration: 450, easing: 'ease-out' })
    window.setTimeout(() => ring.remove(), 470)
    await wait(220, this.signal)
  }

  carry(text: string | null) {
    this.label.textContent = text ?? ''
    this.label.style.display = text ? 'block' : 'none'
  }

  remove() {
    this.el.style.opacity = '0'
    window.setTimeout(() => this.el.remove(), 220)
  }
}

/** Types into a React-controlled input: set the value through the native setter, then fire `input` so React sees it. */
function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

/** Outlines the catalogue item being "picked up", so it's clear where the table comes from. Returns the undo. */
function highlight(el: HTMLElement) {
  const before = { outline: el.style.outline, outlineOffset: el.style.outlineOffset }
  el.style.outline = '2px solid #2563eb'
  el.style.outlineOffset = '2px'
  return () => { el.style.outline = before.outline; el.style.outlineOffset = before.outlineOffset }
}

const tourCardRect = () => document.querySelector('[data-tour-card]')?.getBoundingClientRect()

async function placeTable(signal: AbortSignal): Promise<boolean> {
  const bridge = await waitFor(() => tourBridge.canvas, 3000, signal)
  if (!bridge) return false
  const card = tourCardRect()
  const spot = bridge.findTableSpot(card ? { left: card.left, top: card.top, right: card.right, bottom: card.bottom } : undefined)
  if (!spot) return false

  const itemEl = document.querySelector<HTMLElement>(`[data-tour-item="${spot.item.id}"]`)
  itemEl?.scrollIntoView({ block: 'nearest' })
  const from = itemEl ? centre(itemEl) : { x: 140, y: window.innerHeight / 2 }

  // Starts in the middle of the screen, where the planner is looking, and moves slowly enough to follow.
  const cursor = new Cursor(window.innerWidth / 2, window.innerHeight / 2, signal)
  const unmark = itemEl ? highlight(itemEl) : () => {}
  try {
    await wait(900, signal)
    await cursor.moveTo(from.x, from.y, 1300)
    await wait(400, signal)
    await cursor.press()
    cursor.carry(spot.item.name)
    await wait(500, signal)
    await cursor.moveTo(spot.client.x, spot.client.y, 2200)
    await wait(500, signal)
    cursor.carry(null)
    unmark()
    if (!bridge.placeAt(spot.item, spot.cm)) return false

    // The chair-count popup opens for tables that take chairs; pick the number the demo chose.
    const button = await waitFor(
      () => document.querySelector<HTMLButtonElement>(`[data-tour-chairs="${spot.chairs}"]`),
      2000, signal,
    )
    if (button) {
      await wait(1000, signal)
      const at = centre(button)
      await cursor.moveTo(at.x, at.y, 1000)
      await wait(400, signal)
      await cursor.press()
      button.click()
    }
    await wait(800, signal)
    return true
  } finally {
    unmark()
    cursor.remove()
  }
}

async function addGuest(signal: AbortSignal, name: string): Promise<boolean> {
  const form = await waitFor(() => document.querySelector<HTMLFormElement>('[data-tour="guests-add"]'), 3000, signal)
  const input = form?.querySelector<HTMLInputElement>('input')
  const submit = form?.querySelector<HTMLButtonElement>('button[type="submit"]')
  if (!form || !input || !submit) return false

  input.scrollIntoView({ block: 'center' })
  await wait(150, signal)
  const at = centre(input)
  const cursor = new Cursor(window.innerWidth / 2, window.innerHeight / 2, signal)
  try {
    await wait(900, signal)
    await cursor.moveTo(at.x - input.offsetWidth / 2 + 24, at.y, 1300)
    await wait(400, signal)
    await cursor.press()
    input.focus()
    setInputValue(input, '')
    for (let i = 1; i <= name.length; i++) {
      setInputValue(input, name.slice(0, i))
      await wait(reducedMotion() ? 0 : 120, signal)
    }
    // React enables the button once it has the name.
    const ready = await waitFor(() => (submit.disabled ? null : submit), 1500, signal)
    if (!ready) return false
    await wait(600, signal)
    const b = centre(submit)
    await cursor.moveTo(b.x, b.y, 1000)
    await wait(400, signal)
    await cursor.press()
    submit.click()
    await wait(800, signal)
    return true
  } finally {
    cursor.remove()
  }
}

export async function runDemo(kind: DemoKind, signal: AbortSignal, opts: { guestName: string }): Promise<boolean> {
  try {
    return kind === 'place-table' ? await placeTable(signal) : await addGuest(signal, opts.guestName)
  } catch (err) {
    if (err instanceof Aborted) return false
    console.error('Tour demo failed:', err)
    return false
  }
}
