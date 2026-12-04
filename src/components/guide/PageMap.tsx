'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { isPageMapKey, markSeen, pageMapId, readSeen, type PageMapKey } from '@/lib/pageMap'

type Item = { key: PageMapKey; el: HTMLElement; start: boolean; n: number }
type Box = { top: number; left: number; width: number; height: number }

const PAD = 6
const PANEL_W = 336

const visible = (el: HTMLElement) => {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0
}

/** Every labelled area on the page, in reading order (top to bottom, then left to right), one per key. */
function collect(): Item[] {
  const found: Omit<Item, 'n'>[] = []
  const keys = new Set<string>()
  document.querySelectorAll<HTMLElement>('[data-guide]').forEach((el) => {
    const key = el.dataset.guide
    if (!isPageMapKey(key) || keys.has(key) || !visible(el)) return
    keys.add(key)
    found.push({ key, el, start: el.hasAttribute('data-guide-start') })
  })
  const pos = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return { top: Math.round((r.top + window.scrollY) / 24), left: r.left }
  }
  found.sort((a, b) => {
    const pa = pos(a.el)
    const pb = pos(b.el)
    return pa.top - pb.top || pa.left - pb.left
  })
  return found.map((x, i) => ({ ...x, n: i + 1 }))
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

/**
 * The ? button (in the planner nav and the editor toolbar) and the map it opens over the current page.
 * See lib/pageMap.ts for how pages take part.
 */
export default function PageMap({ className = '' }: { className?: string }) {
  const t = useTranslations('PageMap')
  const pathname = usePathname()
  const pageId = pageMapId(pathname)
  const [available, setAvailable] = useState(false)
  const [seen, setSeen] = useState<string[] | null>(null)
  // The map belongs to the page it was opened on; navigating away closes it.
  const [opened, setOpened] = useState<{ page: string; items: Item[] } | null>(null)
  const items = opened?.page === pageId ? opened.items : null
  const autoTried = useRef(false)

  const open = useCallback(() => {
    const found = collect()
    if (found.length === 0) return
    setOpened({ page: pageId, items: found })
    setSeen(markSeen(pageId))
  }, [pageId])
  const close = useCallback(() => setOpened(null), [])

  // Does this page have a map? Pages render in pieces (client data, tabs), so look again when the DOM changes.
  useEffect(() => {
    let timer: number | undefined
    const check = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const next = readSeen()
        setSeen((prev) => (prev && prev.length === next.length ? prev : next))
        setAvailable(document.querySelector('[data-guide]') !== null)
      }, 250)
    }
    check()
    const mo = new MutationObserver(check)
    mo.observe(document.body, { childList: true, subtree: true })
    return () => {
      mo.disconnect()
      window.clearTimeout(timer)
    }
  }, [pathname])

  // The very first mapped page a planner opens shows its map once by itself; after that only the ? button does.
  useEffect(() => {
    if (!available || seen === null || autoTried.current) return
    autoTried.current = true
    if (seen.length > 0) return
    const id = window.setTimeout(open, 900)
    return () => window.clearTimeout(id)
  }, [available, seen, open])

  // "?" opens or closes the map anywhere outside a text field; Esc closes it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && items) {
        close()
        return
      }
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target) || !available) return
      e.preventDefault()
      if (items) close()
      else open()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [items, available, open, close])

  if (!available) return null
  const unseen = seen !== null && !seen.includes(pageId)

  return (
    <>
      <button
        type="button"
        onClick={() => (items ? close() : open())}
        aria-label={t('button')}
        title={t('buttonHint')}
        aria-expanded={!!items}
        className={`relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border font-serif text-base font-semibold transition-colors ${
          items ? 'border-brand-600 bg-brand-600 text-white' : 'border-brand-200 bg-white text-brand-700 hover:bg-brand-50'
        } ${className}`}
      >
        ?
        {unseen && !items && <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-500" />}
      </button>
      {items && createPortal(<Overlay items={items} onClose={close} firstTime={seen !== null && seen.length <= 1} />, document.body)}
    </>
  )
}

function Overlay({ items, onClose, firstTime }: { items: Item[]; onClose: () => void; firstTime: boolean }) {
  const t = useTranslations('PageMap')
  const maskId = useId()
  const [boxes, setBoxes] = useState<Box[]>([])
  const [view, setView] = useState({ w: 0, h: 0 })
  const [active, setActive] = useState<PageMapKey | null>(null)
  /** Clicked (not just hovered) area: the only one that can move the legend out of its way. */
  const [pinned, setPinned] = useState<PageMapKey | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // Follow the page while it scrolls or resizes underneath.
  useEffect(() => {
    let raf = 0
    const measure = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        setView({ w: window.innerWidth, h: window.innerHeight })
        setBoxes(
          items.map(({ el }) => {
            const r = el.getBoundingClientRect()
            return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 }
          }),
        )
      })
    }
    measure()
    window.addEventListener('scroll', measure, { capture: true, passive: true })
    window.addEventListener('resize', measure)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', measure, { capture: true })
      window.removeEventListener('resize', measure)
    }
  }, [items])

  useEffect(() => {
    panelRef.current?.focus()
  }, [])

  const phone = view.w > 0 && view.w < 640
  // The legend sits on whichever side covers fewer of the labelled areas.
  const overlap = (x0: number, x1: number) =>
    boxes.reduce((sum, b) => sum + Math.max(0, Math.min(x1, b.left + b.width) - Math.max(x0, b.left)) * b.height, 0)
  const preferred: 'left' | 'right' = overlap(view.w - PANEL_W - 24, view.w) <= overlap(0, PANEL_W + 24) ? 'right' : 'left'
  // If the area being pointed at sits under the legend, the legend steps to the other side.
  const activeBox = pinned ? boxes[items.findIndex((x) => x.key === pinned)] : undefined
  const under = (s: 'left' | 'right', b: Box) => (s === 'right' ? b.left + b.width > view.w - PANEL_W - 24 : b.left < PANEL_W + 24)
  const side: 'left' | 'right' = activeBox && under(preferred, activeBox) && !under(preferred === 'right' ? 'left' : 'right', activeBox) ? (preferred === 'right' ? 'left' : 'right') : preferred

  const focus = (i: number) => {
    setActive(items[i].key)
    setPinned(items[i].key)
    items[i].el.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  return (
    <div className="fixed inset-0 z-[60]" role="presentation">
      <svg className="absolute inset-0 h-full w-full" onClick={onClose} aria-hidden>
        <defs>
          <mask id={maskId}>
            <rect width="100%" height="100%" fill="white" />
            {boxes.map((b, i) => (
              <rect key={items[i].key} x={b.left} y={b.top} width={b.width} height={b.height} rx={14} fill="black" />
            ))}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgba(36, 22, 30, 0.5)" mask={`url(#${maskId})`} />
      </svg>

      {boxes.map((b, i) => {
        const it = items[i]
        const on = active === it.key
        const mx = Math.min(Math.max(b.left - 4, 4), view.w - 32)
        const my = Math.min(Math.max(b.top - 10, 4), view.h - 32)
        return (
          <div key={it.key}>
            <div
              aria-hidden
              className={`pointer-events-none absolute rounded-[14px] border-2 transition-colors ${on ? 'border-white' : it.start ? 'border-brand-300' : 'border-white/40'}`}
              style={{ top: b.top, left: b.left, width: b.width, height: b.height }}
            />
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              onMouseEnter={() => setActive(it.key)}
              onClick={() => { setActive(it.key); setPinned(it.key) }}
              className="absolute flex items-center gap-1.5"
              style={{ top: my, left: mx }}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold shadow-md ring-2 transition-transform ${
                  on ? 'scale-110 bg-white text-brand-700 ring-brand-500' : 'bg-brand-600 text-white ring-white'
                }`}
              >
                {it.n}
              </span>
              {it.start && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-brand-700 shadow-md">{t('startHere')}</span>}
            </button>
          </div>
        )
      })}

      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t('title')}
        className={`absolute flex flex-col rounded-2xl border border-gray-200 bg-white shadow-2xl outline-none ${
          phone ? 'inset-x-2 bottom-2 max-h-[45vh]' : `top-20 max-h-[calc(100vh-7rem)] ${side === 'right' ? 'right-4' : 'left-4'}`
        }`}
        style={phone ? undefined : { width: PANEL_W }}
      >
        <div className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-4">
          <h2 className="font-serif text-xl font-semibold text-gray-900">{t('title')}</h2>
          <button type="button" onClick={onClose} className="text-xs text-gray-400 hover:text-gray-700">{t('close')}</button>
        </div>
        <ol className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2">
          {items.map((it, i) => {
            const on = active === it.key
            return (
              <li key={it.key}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(it.key)}
                  onFocus={() => setActive(it.key)}
                  onClick={() => focus(i)}
                  className={`flex w-full gap-3 rounded-xl px-3 py-2 text-left transition-colors ${on ? 'bg-brand-50' : 'hover:bg-gray-50'}`}
                >
                  <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${on || it.start ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-700'}`}>{it.n}</span>
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-gray-900">
                      {t(`${it.key}Title`)}
                      {it.start && <span className="text-[11px] font-normal text-brand-700">{t('startHere')}</span>}
                    </span>
                    <span className="block text-xs leading-relaxed text-gray-500">{t(`${it.key}Text`)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-3">
          <p className="text-[11px] leading-snug text-gray-400">{firstTime ? t('footerFirst') : t('footer')}</p>
          <button type="button" onClick={onClose} className="shrink-0 rounded-full bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700">{t('gotIt')}</button>
        </div>
      </div>
    </div>
  )
}
