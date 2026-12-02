'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import { formatBytes } from '@/lib/payments'
import { FileIcon } from '@/components/ui/icons'
import { addLibraryDocsToProjects, deleteLibraryDoc, openLibraryDoc, setLibraryAutoAdd } from '../actions'

export type LibraryDocView = { id: string; label: string; kind: string; sizeBytes: number; autoAdd: boolean }
export type LibraryProject = { id: string; title: string; date: string | null; dateLabel: string | null; has: string[]; upcoming: boolean }

const card = 'rounded-2xl border border-gray-200 bg-white p-4'

export default function VendorDocs({ docs, projects }: { docs: LibraryDocView[]; projects: LibraryProject[] }) {
  const t = useTranslations('VendorLibrary')
  const tPay = useTranslations('Pay')
  const tip = useTranslations('Tips')
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set()) // `${projectId}|${docId}`

  const run = (fn: () => Promise<{ error?: string; added?: number } | void>) =>
    start(async () => {
      setError(null)
      setNotice(null)
      const r = await fn()
      if (r && 'error' in r && r.error) setError(r.error)
      else router.refresh()
    })

  const toggle = (key: string) =>
    setPicked((cur) => {
      const next = new Set(cur)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const addPicked = () =>
    run(async () => {
      // One call per document so each goes only to the projects it was ticked for.
      let added = 0
      for (const doc of docs) {
        const ids = projects.filter((p) => picked.has(`${p.id}|${doc.id}`)).map((p) => p.id)
        if (ids.length === 0) continue
        const r = await addLibraryDocsToProjects([doc.id], ids)
        if ('error' in r) return r
        added += r.added ?? 0
      }
      setPicked(new Set())
      setNotice(t('addedCount', { count: added }))
    })

  const open = (id: string) =>
    run(async () => {
      const r = await openLibraryDoc(id)
      if ('error' in r) return r
      window.open(r.url, '_blank', 'noopener')
    })

  const groups = [
    { key: 'upcoming', title: t('upcoming'), items: projects.filter((p) => p.upcoming) },
    { key: 'past', title: t('past'), items: projects.filter((p) => !p.upcoming) },
  ].filter((g) => g.items.length > 0)

  return (
    <div className="space-y-5">
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{notice}</p>}

      <section className={card}>
        <h2 className="flex items-center gap-2 font-serif text-xl text-gray-900">{t('documents')}<InfoTip text={tip('vendorDocs')} /></h2>
        {docs.length === 0 ? (
          <p className="mt-2 text-sm text-gray-500">{t('noDocs')}</p>
        ) : (
          <ul className="mt-2 divide-y divide-gray-100">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50"><FileIcon className="h-4 w-4 text-brand-600" /></span>
                <div className="min-w-0 flex-1">
                  <button onClick={() => open(d.id)} disabled={pending} className="truncate text-left font-medium text-gray-900 hover:text-brand-600 hover:underline">{d.label}</button>
                  <p className="text-xs text-gray-500">{tPay(`docKind_${d.kind}` as 'docKind_other')} · {formatBytes(d.sizeBytes)}</p>
                </div>
                <label className="flex items-center gap-1.5 text-xs text-gray-600">
                  <input type="checkbox" checked={d.autoAdd} disabled={pending} onChange={() => run(() => setLibraryAutoAdd(d.id, !d.autoAdd))} />
                  {t('autoAdd')}
                </label>
                <button
                  onClick={() => { if (window.confirm(t('confirmDelete', { label: d.label }))) run(() => deleteLibraryDoc(d.id)) }}
                  disabled={pending}
                  className="text-xs text-red-600 hover:underline"
                >
                  {t('remove')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={card}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-xl text-gray-900">{t('projects')}</h2>
          {picked.size > 0 && (
            <button onClick={addPicked} disabled={pending} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">
              {t('addSelected', { count: picked.size })}
            </button>
          )}
        </div>
        {projects.length === 0 && <p className="mt-2 text-sm text-gray-500">{t('noProjects')}</p>}
        {groups.map((g) => (
          <div key={g.key} className="mt-3">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{g.title}</p>
            <ul className="mt-1 divide-y divide-gray-100">
              {g.items.map((p) => (
                <li key={p.id} className="py-2.5 text-sm">
                  <div className="flex items-baseline gap-2">
                    <Link href={`/planner/projects/${p.id}`} className="font-medium text-gray-900 hover:text-brand-600 hover:underline">{p.title}</Link>
                    {p.dateLabel && <span className="text-xs text-gray-500">{p.dateLabel}</span>}
                  </div>
                  {docs.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                      {docs.map((d) => {
                        const there = p.has.includes(d.id)
                        return (
                          <label key={d.id} className={`flex items-center gap-1.5 text-xs ${there ? 'text-gray-400' : 'text-gray-700'}`}>
                            <input
                              type="checkbox"
                              checked={there || picked.has(`${p.id}|${d.id}`)}
                              disabled={there || pending}
                              onChange={() => toggle(`${p.id}|${d.id}`)}
                            />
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
    </div>
  )
}
