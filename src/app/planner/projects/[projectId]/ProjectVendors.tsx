'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { ATTACHMENT_ACCEPT, checkAttachment } from '@/lib/payments'
import { uploadProjectDocument } from '@/lib/supabase/paymentQueries'
import {
  addProjectVendor,
  removeProjectVendor,
  addVendorThread,
  updateVendorThread,
  deleteVendorThread,
} from '@/app/planner/projectVendorActions'

export type VendorOption = { id: string; name: string }
export type VendorThread = {
  id: string
  rental_company_id: string
  title: string
  quantity: number | null
}

/**
 * "Vendors on this project" (project hub). Adding a vendor lets that vendor's logins look at the
 * project, read-only: materials, 2D map, timetable and run-down. Never guests, payments or documents.
 * Under each vendor: request threads (migration 061), e.g. "Flowers". Proposals, contracts and the notes chat for a thread live in Payments → Contracts & other documents.
 */
export default function ProjectVendors({
  projectId,
  teamId,
  options,
  addedIds,
  threads,
  embedded = false,
}: {
  /** Inside a collapsed hub row: no own title or card (the row has them). */
  embedded?: boolean
  projectId: string
  teamId: string
  options: VendorOption[]
  addedIds: string[]
  threads: VendorThread[]
}) {
  const t = useTranslations('ProjectVendors')
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pick, setPick] = useState('')
  const [pending, startTransition] = useTransition()

  const added = options.filter((o) => addedIds.includes(o.id))
  const available = options.filter((o) => !addedIds.includes(o.id))

  const run = (fn: () => Promise<{ error?: string }>) => {
    setError(null)
    startTransition(async () => {
      const result = await fn()
      if (result.error) setError(result.error)
      else router.refresh()
    })
  }

  return (
    <section className={embedded ? 'rounded-xl border border-gray-200 bg-white' : 'rounded-2xl border border-gray-200 bg-white shadow-sm'} aria-labelledby={embedded ? undefined : 'pv-h'}>
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        {embedded ? <span className="mr-auto" /> : <h2 id="pv-h" className="mr-auto text-base font-medium text-gray-900">{t('title')}</h2>}
        {available.length > 0 && (
          <>
            <select
              value={pick}
              onChange={(e) => setPick(e.target.value)}
              aria-label={t('choose')}
              className="w-40 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-800"
            >
              <option value="">{t('choose')}</option>
              {available.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={pending || !pick}
              onClick={() => { const id = pick; setPick(''); run(() => addProjectVendor(projectId, id)) }}
              className="rounded-full bg-brand-600 px-3 py-1 text-xs text-white hover:bg-brand-700 disabled:opacity-40"
            >
              {t('add')}
            </button>
          </>
        )}
      </div>

      <details className="group px-4 pb-2">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs text-gray-400 hover:text-gray-600">
          <span className="transition group-open:rotate-90">›</span> {t('howItWorks')}
        </summary>
        <div className="mt-2 space-y-2 rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-500">
          <p>{t('help')}</p>
          <p>{t('lineHelp')}</p>
        </div>
      </details>

      {error && <p className="px-4 pb-2 text-sm text-red-600">{error}</p>}

      {added.length === 0 ? (
        <p className="border-t border-gray-100 px-4 py-4 text-sm text-gray-400">
          {options.length === 0 ? t('noVendorsExist') : t('none')}
        </p>
      ) : (
        <ul className="divide-y divide-gray-100 border-t border-gray-100">
          {added.map((v) => {
            const mine = threads.filter((l) => l.rental_company_id === v.id)
            return (
              <li key={v.id} className="px-4 py-2.5">
                <div className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 truncate font-medium text-gray-900">{v.name}</span>
                  <span className="shrink-0 text-xs text-gray-400">{t('requestCount', { count: mine.length })}</span>
                  {mine.length > 0 && (
                    <Link href={`/planner/projects/${projectId}/payments?tab=documents`} className="ml-auto shrink-0 text-xs text-brand-600 hover:underline">
                      {t('lineOpen')}
                    </Link>
                  )}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => removeProjectVendor(projectId, v.id))}
                    aria-label={`${t('remove')} ${v.name}`}
                    title={t('remove')}
                    className={`${mine.length > 0 ? '' : 'ml-auto '}shrink-0 rounded-full p-1 text-gray-300 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50`}
                  >
                    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M5 5l10 10M15 5L5 15" /></svg>
                  </button>
                </div>
                <VendorThreads projectId={projectId} teamId={teamId} companyId={v.id} threads={mine} pending={pending} run={run} />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function VendorThreads({
  projectId,
  teamId,
  companyId,
  threads,
  pending,
  run,
}: {
  projectId: string
  teamId: string
  companyId: string
  threads: VendorThread[]
  pending: boolean
  run: (fn: () => Promise<{ error?: string }>) => void
}) {
  const t = useTranslations('ProjectVendors')
  const tp = useTranslations('Pay')
  const router = useRouter()
  const [desc, setDesc] = useState('')
  const [qty, setQty] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [fileKey, setFileKey] = useState(0)
  const [editId, setEditId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [editDesc, setEditDesc] = useState('')
  const [editQty, setEditQty] = useState('')

  const toQty = (v: string) => (v.trim() === '' ? null : Number(v))
  const input = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 placeholder:text-gray-400'
  const textBtn = 'rounded-md px-1.5 py-0.5 text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-50'

  return (
    <div className="mt-1 space-y-1 pl-3">
      {threads.length > 0 && (
        <ul>
          {threads.map((l) =>
            editId === l.id ? (
              <li key={l.id} className="flex flex-wrap items-center gap-2 py-1">
                <input
                  value={editDesc} maxLength={300} onChange={(e) => setEditDesc(e.target.value)}
                  aria-label={t('linePlaceholder')} className={`${input} min-w-0 flex-1`}
                />
                <input
                  type="number" min={1} value={editQty} onChange={(e) => setEditQty(e.target.value)}
                  aria-label={t('lineQuantity')} placeholder={t('lineQuantity')} className={`${input} w-16 text-right`}
                />
                <button
                  type="button" disabled={pending || editDesc.trim() === ''}
                  className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs text-white hover:bg-brand-700 disabled:opacity-40"
                  onClick={() => run(async () => {
                    const result = await updateVendorThread(projectId, l.id, editDesc, toQty(editQty))
                    if (!result.error) setEditId(null)
                    return result
                  })}
                >
                  {t('lineSave')}
                </button>
                <button type="button" className={textBtn} onClick={() => setEditId(null)}>{t('lineCancel')}</button>
              </li>
            ) : (
              <li key={l.id} className="group/row flex items-center gap-2 py-0.5 text-sm">
                {l.quantity !== null && (
                  <span className="shrink-0 text-xs font-medium text-brand-700">
                    {t('lineQty', { count: l.quantity })}
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate text-gray-700" title={l.title}>{l.title}</span>
                <span className="flex shrink-0 items-center opacity-100 transition sm:opacity-0 sm:group-hover/row:opacity-100 sm:group-focus-within/row:opacity-100">
                  <button
                    type="button" disabled={pending} className={textBtn}
                    onClick={() => { setEditId(l.id); setEditDesc(l.title); setEditQty(l.quantity === null ? '' : String(l.quantity)) }}
                  >
                    {t('lineEdit')}
                  </button>
                  <button
                    type="button" disabled={pending} className={textBtn}
                    onClick={() => run(() => deleteVendorThread(projectId, l.id))}
                  >
                    {t('lineDelete')}
                  </button>
                </span>
              </li>
            ),
          )}
        </ul>
      )}

      {!adding ? (
        <button type="button" onClick={() => setAdding(true)} className="py-0.5 text-xs text-gray-400 hover:text-gray-800 hover:underline">
          + {t('lineAdd')}
        </button>
      ) : (
      <div className="flex items-center gap-2">
        <input
          value={desc} maxLength={300} onChange={(e) => setDesc(e.target.value)} autoFocus
          onKeyDown={(e) => { if (e.key === 'Escape') setAdding(false) }}
          aria-label={t('linePlaceholder')} placeholder={t('linePlaceholder')} className={`${input} min-w-0 flex-1`}
        />
        <input
          type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)}
          aria-label={t('lineQuantity')} placeholder={t('lineQuantity')} className={`${input} w-16 text-right`}
        />
        <label
          title={t('lineAttachHint')}
          className={`relative cursor-pointer rounded-lg border border-gray-200 bg-white p-2 text-gray-500 hover:bg-gray-50 ${files.length > 0 ? 'border-brand-300 text-brand-600' : ''}`}
        >
          <span className="sr-only">{t('lineAttach')}</span>
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M14.5 9.5l-5 5a3 3 0 01-4.2-4.2l6-6a2 2 0 112.8 2.8l-6 6a1 1 0 01-1.4-1.4l5-5" />
          </svg>
          {files.length > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] text-white">{files.length}</span>
          )}
          <input
            key={fileKey} type="file" multiple accept={ATTACHMENT_ACCEPT} className="sr-only"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 10))}
          />
        </label>
        <button
          type="button" disabled={pending || desc.trim() === ''}
          onClick={() => run(async () => {
            // Check the files first so a bad file doesn't leave a half-made request behind.
            for (const f of files) {
              const problem = await checkAttachment(f, tp)
              if (problem) return { error: `${f.name}: ${problem}` }
            }
            const result = await addVendorThread(projectId, companyId, desc, toQty(qty))
            if (result.error || !result.threadId) return { error: result.error }
            const failed: string[] = []
            for (const f of files) {
              try {
                await uploadProjectDocument(
                  {
                    teamId, projectId, file: f, kind: 'other',
                    label: f.name.replace(/\.(pdf|jpe?g|png|webp)$/i, '').slice(0, 150) || f.name.slice(0, 150),
                    vendorName: null, paymentId: null, rentalCompanyId: companyId, threadId: result.threadId, sharedWithVendor: true,
                  },
                  tp,
                )
              } catch (e) {
                failed.push(`${f.name}: ${e instanceof Error ? e.message : t('filesFailed')}`)
              }
            }
            setDesc(''); setQty(''); setFiles([]); setFileKey((k) => k + 1); setAdding(false)
            if (failed.length > 0) router.refresh() // the request exists even though some files failed
            return failed.length > 0 ? { error: `${t('filesFailed')} ${failed.join(' · ')}` } : result
          })}
          className="shrink-0 rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40"
        >
          {t('lineAdd')}
        </button>
      </div>
      )}
      {files.length > 0 && <p className="truncate text-xs text-gray-500">{files.map((f) => f.name).join(', ')}</p>}
    </div>
  )
}
