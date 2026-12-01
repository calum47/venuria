'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { getVendorBell, type VendorBellItem } from '@/app/rental/documents/actions'
import { BELL_REFRESH_EVENT } from '@/lib/notifications'
import { BellButton, BellEmpty, BellItem, BellPanel, BellSection } from '@/components/nav/BellParts'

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
    <BellItem
      key={`${i.kind}:${i.id}`}
      href={`/rental/projects/${i.projectId}/documents`}
      onNavigate={() => setOpen(false)}
      icon={i.kind === 'doc' ? 'file' : 'note'}
      title={i.kind === 'doc' ? t('sharedFile', { label: i.label }) : t('newNotes', { count: i.count })}
      project={i.projectLabel}
    >
      <span className="truncate">{i.kind === 'doc' ? tp(`docKind_${i.docKind}` as 'docKind_other') : i.title}</span>
    </BellItem>
  )

  return (
    <div ref={rootRef} className="relative">
      <BellButton count={items.length} label={items.length > 0 ? t('ariaNew', { count: items.length }) : t('aria')} expanded={open} onClick={() => setOpen((o) => !o)} />
      {open && (
        <BellPanel title={t('aria')} count={items.length}>
          {items.length === 0 ? (
            <BellEmpty>{t('empty')}</BellEmpty>
          ) : (
            <>
              {docs.length > 0 && <BellSection title={t('filesGroup')} count={docs.length}>{docs.map(row)}</BellSection>}
              {notes.length > 0 && <BellSection title={t('notesGroup')} count={notes.length}>{notes.map(row)}</BellSection>}
            </>
          )}
        </BellPanel>
      )}
    </div>
  )
}
