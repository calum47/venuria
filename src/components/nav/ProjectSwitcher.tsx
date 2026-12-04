'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import { formatDate } from '@/lib/projectDates'
import { activeSection, PROJECT_SECTIONS } from '@/lib/projectNav'
import { loadProjectList, loadRecentIds, type ProjectPick } from './projectList'
import { useOutsideClose } from './useOutsideClose'

const UUID = /\/(?:planner\/projects|editor)\/([0-9a-f-]{36})/i

/**
 * "Which wedding?" in the top bar: recent projects first, then all, with a filter. Opening another project keeps
 * the section you are in (Guests → the other wedding's Guests). Replaces the single "Last project" link.
 */
export default function ProjectSwitcher() {
  const t = useTranslations('Nav')
  const tc = useTranslations('Common')
  const locale = useLocale() as Locale
  const pathname = usePathname()
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [all, setAll] = useState<ProjectPick[] | null>(null)
  const [recent, setRecent] = useState<string[]>([])
  const close = useCallback(() => setOpen(false), [])
  useOutsideClose(ref, open, close)

  const currentId = UUID.exec(pathname)?.[1]?.toLowerCase() ?? null
  const section = currentId ? activeSection(pathname, currentId) : null
  const current = all?.find((p) => p.id === currentId)
  const hrefFor = (id: string) => {
    const s = PROJECT_SECTIONS.find((x) => x.key === section)
    return s ? s.href(id) : `/planner/projects/${id}`
  }

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next) {
      setQ('')
      loadProjectList(tc('unknownVenue')).then(setAll).catch(() => setAll([]))
      loadRecentIds().then(setRecent).catch(() => setRecent([]))
    }
  }

  const shown = useMemo(() => {
    if (!all) return null
    const needle = q.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    if (needle) return { recent: [], rest: all.filter((p) => p.title.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(needle)).slice(0, 30) }
    const r = recent.map((id) => all.find((p) => p.id === id)).filter((p): p is ProjectPick => !!p)
    return { recent: r, rest: all.filter((p) => !recent.includes(p.id)).slice(0, 30) }
  }, [all, recent, q])

  const item = (p: ProjectPick) => (
    <li key={p.id}>
      <Link href={hrefFor(p.id)} onClick={close} className={`flex items-baseline gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-gray-100 ${p.id === currentId ? 'bg-brand-50 text-brand-800' : 'text-gray-800'}`}>
        <span className="min-w-0 flex-1 truncate">{p.title}</span>
        {p.date && <span className="shrink-0 text-[11px] text-gray-400">{formatDate(p.date, locale)}</span>}
      </Link>
    </li>
  )

  return (
    <div ref={ref} className="relative" data-tour="project-switcher">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex max-w-[16rem] items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50"
      >
        <span className="truncate">{currentId && current ? current.title : t('switchProject')}</span>
        <span aria-hidden className="text-gray-400">▾</span>
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-80 rounded-xl border border-gray-200 bg-white p-2 shadow-lg">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('filterProjects')} className="mb-2 w-full rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm" />
          {!shown ? (
            <p className="px-2.5 py-2 text-xs text-gray-400">…</p>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              {shown.recent.length > 0 && (
                <>
                  <p className="px-2.5 pb-1 text-[10px] uppercase tracking-wide text-gray-400">{t('recent')}</p>
                  <ul className="mb-2">{shown.recent.map(item)}</ul>
                  <p className="px-2.5 pb-1 text-[10px] uppercase tracking-wide text-gray-400">{t('allProjects')}</p>
                </>
              )}
              <ul>{shown.rest.map(item)}</ul>
              {shown.recent.length === 0 && shown.rest.length === 0 && <p className="px-2.5 py-2 text-xs text-gray-400">{t('noMatches')}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
