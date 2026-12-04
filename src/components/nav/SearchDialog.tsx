'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { supabase } from '@/lib/supabase/client'
import { loadProjectList, type ProjectPick } from './projectList'

type Hit = { key: string; group: 'projects' | 'guests' | 'vendors'; label: string; sub?: string; href: string }

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
/** Escape the LIKE wildcards in what the planner typed. */
const like = (s: string) => `%${s.replace(/[%_\\]/g, '\\$&')}%`

/**
 * Search across weddings, guests and vendors (top bar, or Ctrl/⌘+K anywhere). Reads go through RLS, so a planner
 * finds only guests of projects they can open. Guest matches open the guest list with that guest selected.
 */
export default function SearchDialog() {
  const t = useTranslations('Nav')
  const tc = useTranslations('Common')
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [active, setActive] = useState(0)
  const [projects, setProjects] = useState<ProjectPick[]>([])
  const seq = useRef(0)

  const show = useCallback(() => {
    setOpen(true)
    setQ('')
    setHits([])
    setActive(0)
    loadProjectList(tc('unknownVenue')).then(setProjects).catch(() => setProjects([]))
  }, [tc])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        show()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [show])

  useEffect(() => {
    const term = q.trim()
    if (!open || term.length < 2) return
    const mine = ++seq.current
    const timer = window.setTimeout(async () => {
      const titleOf = new Map(projects.map((p) => [p.id, p.title]))
      const projectHits: Hit[] = projects
        .filter((p) => fold(p.title).includes(fold(term)))
        .slice(0, 5)
        .map((p) => ({ key: `p-${p.id}`, group: 'projects', label: p.title, href: `/planner/projects/${p.id}` }))
      const [{ data: guests }, { data: vendors }] = await Promise.all([
        supabase.from('guests').select('id, name, project_id').ilike('name', like(term)).order('name').limit(8),
        supabase.from('team_vendors').select('id, name').ilike('name', like(term)).order('name').limit(5),
      ])
      if (mine !== seq.current) return
      const guestHits: Hit[] = (guests ?? []).map((g) => ({
        key: `g-${g.id}`,
        group: 'guests',
        label: g.name as string,
        sub: titleOf.get(g.project_id as string),
        href: `/planner/projects/${g.project_id}/guests?guest=${g.id}`,
      }))
      const vendorHits: Hit[] = (vendors ?? []).map((v) => ({ key: `v-${v.id}`, group: 'vendors', label: v.name as string, href: `/planner/vendors/${v.id}` }))
      setHits([...projectHits, ...guestHits, ...vendorHits])
      setActive(0)
    }, 200)
    return () => window.clearTimeout(timer)
  }, [q, open, projects])

  const go = (h: Hit) => {
    setOpen(false)
    router.push(h.href)
  }

  // Under two letters nothing is searched; old hits are not shown.
  const shown = q.trim().length >= 2 ? hits : []
  const groupLabel = { projects: t('resultProjects'), guests: t('resultGuests'), vendors: t('resultVendors') }

  return (
    <>
      <button type="button" onClick={show} title={`${t('search')} (Ctrl+K)`} aria-label={t('search')} className="flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-400 hover:bg-gray-50 hover:text-gray-700">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="h-4 w-4" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>
        <span className="hidden lg:inline">{t('search')}</span>
        <kbd className="hidden rounded border border-gray-200 px-1 text-[10px] text-gray-400 lg:inline">Ctrl K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/20 px-4 pt-[12vh]" onMouseDown={() => setOpen(false)}>
          <div role="dialog" aria-label={t('search')} className="w-full max-w-xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setOpen(false)
                else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)) }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
                else if (e.key === 'Enter' && shown[active]) go(shown[active])
              }}
              placeholder={t('searchPlaceholder')}
              className="w-full border-b border-gray-100 px-4 py-3 text-base outline-none"
            />
            <ul className="max-h-[60vh] overflow-y-auto p-2">
              {shown.map((h, i) => (
                <li key={h.key}>
                  {(i === 0 || shown[i - 1].group !== h.group) && <p className="px-2.5 pb-1 pt-2 text-[10px] uppercase tracking-wide text-gray-400">{groupLabel[h.group]}</p>}
                  <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(h)} className={`flex w-full items-baseline gap-2 rounded-md px-2.5 py-1.5 text-left text-sm ${i === active ? 'bg-brand-50 text-brand-800' : 'text-gray-800'}`}>
                    <span className="min-w-0 flex-1 truncate">{h.label}</span>
                    {h.sub && <span className="shrink-0 truncate text-xs text-gray-400">{h.sub}</span>}
                  </button>
                </li>
              ))}
              {q.trim().length >= 2 && shown.length === 0 && <li className="px-2.5 py-2 text-sm text-gray-400">{t('noMatches')}</li>}
            </ul>
          </div>
        </div>
      )}
    </>
  )
}
