'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { addLibraryDocsToProjects, linkVendorToProject, unlinkVendorFromProject } from '../actions'
import type { LibraryDocView } from './VendorDocs'

export type VendorWedding = {
  id: string
  title: string
  dateLabel: string | null
  upcoming: boolean
  /** Linked by hand here (can be removed here); otherwise it is on the wedding through payments or the timetable. */
  manual: boolean
  /** Library document ids the wedding already has. */
  has: string[]
}

/** The weddings this vendor is on, "Add to a wedding", and (Leads/Managers) ticking library documents into a wedding. */
export default function VendorWeddings({
  vendorId,
  weddings,
  options,
  docs,
}: {
  vendorId: string
  weddings: VendorWedding[]
  /** Weddings the planner can edit that the vendor is not on yet. */
  options: { id: string; title: string }[]
  /** Library documents, or null for Members (no library access). */
  docs: LibraryDocView[] | null
}) {
  const t = useTranslations('VendorLibrary')
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [choice, setChoice] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set()) // `${projectId}|${docId}`

  const run = (fn: () => Promise<{ error?: string; added?: number } | { success: true; added?: number } | void>, after?: (added?: number) => void) =>
    start(async () => {
      setError(null)
      setNotice(null)
      const r = await fn()
      if (r && 'error' in r && r.error) return setError(r.error)
      after?.(r && 'added' in r ? r.added : undefined)
      router.refresh()
    })

  const toggle = (key: string) =>
    setPicked((cur) => {
      const next = new Set(cur)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const addPicked = () =>
    run(
      async () => {
        let added = 0
        for (const doc of docs ?? []) {
          const ids = weddings.filter((w) => picked.has(`${w.id}|${doc.id}`)).map((w) => w.id)
          if (ids.length === 0) continue
          const r = await addLibraryDocsToProjects([doc.id], ids)
          if ('error' in r) return r
          added += r.added ?? 0
        }
        return { success: true as const, added }
      },
      (added) => {
        setPicked(new Set())
        setNotice(t('addedCount', { count: added ?? 0 }))
      },
    )

  const groups = [
    { key: 'upcoming', title: t('upcoming'), items: weddings.filter((w) => w.upcoming) },
    { key: 'past', title: t('past'), items: weddings.filter((w) => !w.upcoming) },
  ].filter((g) => g.items.length > 0)

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold text-gray-900">{t('weddingsTitle')}</h2>
        {picked.size > 0 && (
          <button onClick={addPicked} disabled={pending} className="rounded-full bg-brand-600 px-3 py-1 text-sm text-white hover:bg-brand-700 disabled:opacity-50">
            {t('addSelected', { count: picked.size })}
          </button>
        )}
      </div>

      {options.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (choice) run(() => linkVendorToProject(vendorId, choice), () => setChoice(''))
          }}
          className="mt-3 flex flex-wrap gap-2"
        >
          <select value={choice} onChange={(e) => setChoice(e.target.value)} aria-label={t('addToWedding')} className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900">
            <option value="">{t('pickWedding')}</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
          </select>
          <button disabled={!choice || pending} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{t('addToWedding')}</button>
        </form>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      {notice && <p className="mt-3 text-sm text-green-700">{notice}</p>}
      {weddings.length === 0 && <p className="mt-3 text-sm text-gray-400">{t('noProjects')}</p>}

      {groups.map((g) => (
        <div key={g.key} className="mt-4">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{g.title}</p>
          <ul className="mt-1 divide-y divide-gray-100">
            {g.items.map((w) => (
              <li key={w.id} className="py-2.5 text-sm">
                <div className="flex items-baseline gap-2">
                  <Link href={`/planner/projects/${w.id}`} className="min-w-0 truncate font-medium text-gray-900 hover:text-brand-600 hover:underline">{w.title}</Link>
                  {w.dateLabel && <span className="shrink-0 text-xs text-gray-500">{w.dateLabel}</span>}
                  <span className="ml-auto shrink-0">
                    {w.manual ? (
                      <button type="button" disabled={pending} onClick={() => run(() => unlinkVendorFromProject(vendorId, w.id))} className="text-xs text-gray-400 hover:text-red-600">
                        {t('takeOff')}
                      </button>
                    ) : (
                      <span title={t('linkedVia')} className="text-xs text-gray-300">•</span>
                    )}
                  </span>
                </div>
                {docs && docs.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                    {docs.map((d) => {
                      const there = w.has.includes(d.id)
                      return (
                        <label key={d.id} className={`flex items-center gap-1.5 text-xs ${there ? 'text-gray-400' : 'text-gray-700'}`}>
                          <input type="checkbox" checked={there || picked.has(`${w.id}|${d.id}`)} disabled={there || pending} onChange={() => toggle(`${w.id}|${d.id}`)} />
                          {d.label}{there ? ` · ${t('alreadyAdded')}` : ''}
                        </label>
                      )
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  )
}
