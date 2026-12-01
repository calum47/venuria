'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'

/** Shared look of the planner's and the vendor's notification bell. */
export const bellItemCls = 'group flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors hover:bg-gray-50'

export function BellButton({ count, label, expanded, onClick }: { count: number; label: string; expanded: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      className={`relative rounded-full p-2 text-gray-600 transition-colors hover:bg-gray-100 ${expanded ? 'bg-gray-100' : ''}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 h-4 min-w-[16px] rounded-full bg-red-600 px-1 text-center text-[10px] leading-4 text-white ring-2 ring-white">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </button>
  )
}

/**
 * The dropdown: a title row with the number of items and an (i) button that shows how the bell works,
 * then the sections. Scrolls inside itself so a long list never runs off the screen.
 */
export function BellPanel({ title, count = 0, hint, infoLabel, children }: { title: string; count?: number; hint?: string; infoLabel?: string; children: ReactNode }) {
  const [showHint, setShowHint] = useState(false)
  return (
    <div className="absolute right-0 z-50 mt-2 flex max-h-[75vh] w-[min(23rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl 3xl:w-[26rem]">
      <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-3">
        <p className="font-serif text-xl text-gray-900">{title}</p>
        {count > 0 && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium tabular-nums text-brand-800">{count}</span>}
        <span className="flex-1" />
        {hint && (
          <button
            type="button"
            onClick={() => setShowHint((s) => !s)}
            aria-expanded={showHint}
            aria-label={infoLabel ?? 'Info'}
            title={infoLabel}
            className={`flex h-7 w-7 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 ${showHint ? 'bg-gray-100 text-gray-700' : ''}`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-4 w-4" aria-hidden>
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5M12 8h.01" />
            </svg>
          </button>
        )}
      </div>
      {hint && showHint && <p className="border-b border-gray-100 bg-gray-50 px-4 py-2.5 text-xs leading-relaxed text-gray-600">{hint}</p>}
      <div className="overflow-y-auto py-1">{children}</div>
    </div>
  )
}

export function BellSection({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="px-1.5 pb-1 [&+&]:border-t [&+&]:border-gray-100">
      <h3 className="flex items-center gap-1.5 px-3 pb-0.5 pt-2.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">
        {title}
        {count !== undefined && count > 1 && <span className="tabular-nums text-gray-300">· {count}</span>}
      </h3>
      <ul>{children}</ul>
    </section>
  )
}

export function BellEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 pb-8 pt-6 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden>
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <p className="text-sm text-gray-500">{children}</p>
    </div>
  )
}

export type BellIconKind = 'guests' | 'payment' | 'file' | 'note' | 'task' | 'proof'
export type BellTone = 'brand' | 'red' | 'amber' | 'gray'

const TONE_ICON: Record<BellTone, string> = {
  brand: 'bg-brand-50 text-brand-700',
  red: 'bg-red-50 text-red-600',
  amber: 'bg-amber-50 text-amber-700',
  gray: 'bg-gray-100 text-gray-500',
}

const TONE_PILL: Record<BellTone, string> = {
  brand: 'bg-brand-50 text-brand-800',
  red: 'bg-red-50 text-red-700',
  amber: 'bg-amber-50 text-amber-800',
  gray: 'bg-gray-100 text-gray-600',
}

/** A small coloured status label inside a bell row ("11 days overdue", "Assigned to you"). */
export function BellPill({ tone, children }: { tone: BellTone; children: ReactNode }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE_PILL[tone]}`}>{children}</span>
}

/**
 * One bell row: a round icon (its colour says how urgent it is), the main line, an optional figure on the right,
 * and the details underneath. `project` is the wedding it belongs to, shown last and lightest.
 */
export function BellItem({
  href,
  onNavigate,
  icon,
  tone = 'brand',
  title,
  right,
  project,
  children,
}: {
  href: string
  onNavigate: () => void
  icon: BellIconKind
  tone?: BellTone
  title: ReactNode
  right?: ReactNode
  project?: string
  children?: ReactNode
}) {
  return (
    <li>
      <Link href={href} onClick={onNavigate} className={bellItemCls}>
        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${TONE_ICON[tone]}`}>
          <BellIcon kind={icon} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 truncate font-medium text-gray-900">{title}</span>
            {right && <span className="shrink-0 font-serif text-base font-semibold lining-nums tabular-nums text-gray-900">{right}</span>}
          </span>
          {children && <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">{children}</span>}
          {project && <span className="mt-0.5 block truncate text-xs text-gray-400">{project}</span>}
        </span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-2 h-3.5 w-3.5 shrink-0 text-gray-300 transition-colors group-hover:text-gray-500" aria-hidden>
          <path d="M9 6l6 6-6 6" />
        </svg>
      </Link>
    </li>
  )
}

function BellIcon({ kind }: { kind: BellIconKind }) {
  const common = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, className: 'h-4 w-4', 'aria-hidden': true }
  switch (kind) {
    case 'guests':
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5" />
          <path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.3c1.6.7 2.7 2.3 3 4.7" />
        </svg>
      )
    case 'payment':
      return (
        <svg {...common}>
          <rect x="3" y="6" width="18" height="13" rx="2.5" />
          <path d="M3 10h18M7 15h3" />
        </svg>
      )
    case 'file':
      return (
        <svg {...common}>
          <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
          <path d="M14 3v5h5M9 13h6M9 17h4" />
        </svg>
      )
    case 'note':
      return (
        <svg {...common}>
          <path d="M20 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z" />
        </svg>
      )
    case 'task':
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M8.5 12.5l2.5 2.5 4.5-5" />
        </svg>
      )
    case 'proof':
      return (
        <svg {...common}>
          <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
          <path d="M9.5 11.5l2 2 3.5-4" />
        </svg>
      )
  }
}
