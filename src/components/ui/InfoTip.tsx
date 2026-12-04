'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'

const WIDTH = 260
const GAP = 6
const MARGIN = 8

/**
 * A small "i" that explains a card, tab or field in a sentence or two.
 * Hover or keyboard focus opens it on desktop, a tap opens it on touch screens; Esc, a click outside or moving away closes it.
 * The bubble is drawn in a portal with fixed positioning, so cards with overflow-hidden never clip it.
 * Safe inside <summary> and other clickable rows: its clicks never reach the parent. Not for use inside <a> (wrap the link instead).
 */
export default function InfoTip({ text, className = '' }: { text: string; className?: string }) {
  const t = useTranslations('Tips')
  const id = useId()
  const btn = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null)
  const closeTimer = useRef(0)

  const place = useCallback(() => {
    const el = btn.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const w = Math.min(WIDTH, vw - MARGIN * 2)
    const left = Math.min(Math.max(MARGIN, r.left + r.width / 2 - w / 2), vw - w - MARGIN)
    // Below the icon when there is room, otherwise above it.
    setPos(vh - r.bottom > 140 ? { left, top: r.bottom + GAP } : { left, bottom: vh - r.top + GAP })
  }, [])

  const show = useCallback(() => {
    window.clearTimeout(closeTimer.current)
    place()
    setOpen(true)
  }, [place])

  const hide = useCallback(() => {
    setOpen(false)
    setPinned(false)
  }, [])

  // Closing on mouse-leave waits a moment, so the pointer can cross the gap between icon and bubble.
  const hideSoon = useCallback(() => {
    if (pinned) return
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setOpen(false), 120)
  }, [pinned])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); hide() } }
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (btn.current?.contains(target) || document.getElementById(id)?.contains(target)) return
      hide()
    }
    const onMove = () => place()
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('scroll', onMove, true)
    window.addEventListener('resize', onMove)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('scroll', onMove, true)
      window.removeEventListener('resize', onMove)
    }
  }, [open, hide, place, id])

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-label={t('aria')}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={(e) => {
          // Never toggle a parent <details> or follow a parent row's click.
          e.preventDefault()
          e.stopPropagation()
          if (open && pinned) hide()
          else { show(); setPinned(true) }
        }}
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') show() }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') hideSoon() }}
        onFocus={show}
        onBlur={() => { if (!pinned) setOpen(false) }}
        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-gray-300 align-middle font-serif text-[10px] font-semibold italic leading-none text-gray-400 transition-colors hover:border-brand-400 hover:text-brand-600 focus-visible:border-brand-500 focus-visible:text-brand-600 focus-visible:outline-none ${open ? 'border-brand-400 text-brand-600' : ''} ${className}`}
      >
        i
      </button>
      {open && pos && typeof document !== 'undefined' && createPortal(
        <div
          id={id}
          role="tooltip"
          onPointerEnter={() => window.clearTimeout(closeTimer.current)}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') hideSoon() }}
          className="fixed z-[80] rounded-lg border border-gray-200 bg-white px-3 py-2 text-left text-xs font-normal normal-case leading-relaxed tracking-normal text-gray-600 shadow-lg"
          style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: Math.min(WIDTH, window.innerWidth - MARGIN * 2) }}
        >
          {text}
        </div>,
        document.body,
      )}
    </>
  )
}
