'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { getVendorBell, type VendorBellItem } from '@/app/rental/documents/actions'
import { BELL_REFRESH_EVENT } from '@/lib/notifications'
import { BellButton, BellEmpty, BellPanel, BellSection, bellItemCls } from '@/components/nav/BellParts'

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

  const docs = items.filter((i) => i.kind === 'doc')
  const notes = items.filter((i) => i.kind !== 'doc')
  const row = (i: VendorBellItem) => (
    <li key={`${i.kind}:${i.id}`}>
      <Link href={`/rental/projects/${i.projectId}/documents`} onClick={() => setOpen(false)} className={bellItemCls}>
        <span className="block truncate font-medium text-gray-900">
          {i.kind === 'doc' ? t('sharedFile', { label: i.label }) : t('newNotes', { count: i.count })}
        </span>
        <span className="block text-xs text-gray-500">
          {i.kind === 'doc' ? `${tp(`docKind_${i.docKind}` as 'docKind_other')} · ` : `${i.title} · `}
          {i.projectLabel}
        </span>
      </Link>
    </li>
  )

  return (
    <div ref={rootRef} className="relative">
      <BellButton count={items.length} label={items.length > 0 ? t('ariaNew', { count: items.length }) : t('aria')} expanded={open} onClick={() => setOpen((o) => !o)} />
      {open && (
        <BellPanel title={t('aria')}>
          {items.length === 0 ? (
            <BellEmpty>{t('empty')}</BellEmpty>
          ) : (
            <>
              {docs.length > 0 && <BellSection title={t('filesGroup')}>{docs.map(row)}</BellSection>}
              {notes.length > 0 && <BellSection title={t('notesGroup')}>{notes.map(row)}</BellSection>}
            </>
          )}
        </BellPanel>
      )}
    </div>
  )
}
