'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { getVendorBell, type VendorBellItem } from '@/app/rental/documents/actions'
import { BELL_REFRESH_EVENT } from '@/lib/notifications'

const POLL_MS = 120_000

/** The vendor's bell: planner notes and decisions, and files the planner shared, until opened (migration 062). */
export default function VendorBell() {
  const t = useTranslations('VendorBell')
  const tp = useTranslations('Pay')
  const pathname = usePathname()
  const [items, setItems] = useState<VendorBellItem[]>([])
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const load = useCallback(() => {
    getVendorBell().then(setItems, () => {})
  }, [])

  useEffect(() => {
    load()
  }, [load, pathname])

  useEffect(() => {
    window.addEventListener('focus', load)
    window.addEventListener(BELL_REFRESH_EVENT, load)
    const timer = window.setInterval(load, POLL_MS)
    return () => {
      window.removeEventListener('focus', load)
      window.removeEventListener(BELL_REFRESH_EVENT, load)
      window.clearInterval(timer)
    }
  }, [load])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={items.length > 0 ? t('ariaNew', { count: items.length }) : t('aria')}
        aria-expanded={open}
        className="relative rounded-md p-2 text-gray-600 hover:bg-gray-100"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {items.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 h-4 min-w-[16px] rounded-full bg-red-600 px-1 text-center text-[10px] leading-4 text-white">
            {items.length > 9 ? '9+' : items.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 max-h-[70vh] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {items.length === 0 ? (
            <p className="p-4 text-sm text-gray-500">{t('empty')}</p>
          ) : (
            <ul>
              {items.map((i) => (
                <li key={`${i.kind}:${i.id}`}>
                  <Link href={`/rental/projects/${i.projectId}/documents`} onClick={() => setOpen(false)} className="block px-3 py-2 text-sm hover:bg-gray-50">
                    <span className="block truncate text-gray-900">
                      {i.kind === 'doc' ? t('sharedFile', { label: i.label }) : t('newNotes', { count: i.count })}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {i.kind === 'doc' ? `${tp(`docKind_${i.docKind}` as 'docKind_other')} · ` : `${i.title} · `}
                      {i.projectLabel}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
