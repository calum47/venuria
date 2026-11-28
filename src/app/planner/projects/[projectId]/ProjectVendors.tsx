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
}: {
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
      const r = await fn()
      if (r.error) setError(r.error)
      else router.refresh()
    })
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 space-y-3" aria-labelledby="pv-h">
      <div>
        <h2 id="pv-h" className="text-xl font-medium text-gray-900">{t('title')}</h2>
        <p className="mt-1 text-sm text-gray-500">{t('help')}</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {added.length === 0 ? (
        <p className="text-sm text-gray-400">{t('none')}</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {added.map((v) => {
            const mine = threads.filter((l) => l.rental_company_id === v.id)
            return (
              <li key={v.id} className="space-y-2 py-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-gray-900">{v.name}</span>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => removeProjectVendor(projectId, v.id))}
                    className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {t('remove')}
                  </button>
                </div>
                <VendorThreads projectId={projectId} teamId={teamId} companyId={v.id} threads={mine} pending={pending} run={run} />
              </li>
            )
          })}
        </ul>
      )}

      {available.length > 0 ? (
        <div className="flex items-center gap-2">
          <select
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            aria-label={t('choose')}
            className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900"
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
            className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40"
          >
            {t('add')}
          </button>
        </div>
      ) : options.length === 0 ? (
        <p className="text-xs text-gray-400">{t('noVendorsExist')}</p>
      ) : null}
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
  const [editDesc, setEditDesc] = useState('')
  const [editQty, setEditQty] = useState('')

  const toQty = (v: string) => (v.trim() === '' ? null : Number(v))
  const input = 'rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900'
  const smallBtn = 'rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'

  return (
    <div className="space-y-2 rounded-xl bg-gray-50 p-3">
      <p className="text-xs text-gray-500">{t('lineHelp')}</p>
      {threads.length > 0 && (
        <Link href={`/planner/projects/${projectId}/payments`} className="inline-block text-xs text-blue-600 hover:underline">{t('lineOpen')}</Link>
      )}
      {threads.length === 0 ? (
        <p className="text-xs text-gray-400">{t('lineNone')}</p>
      ) : (
        <ul className="space-y-2">
          {threads.map((l) =>
            editId === l.id ? (
              <li key={l.id} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={editDesc} maxLength={300} onChange={(e) => setEditDesc(e.target.value)}
                    aria-label={t('linePlaceholder')} className={`${input} min-w-0 flex-1`}
                  />
                  <input
                    type="number" min={1} value={editQty} onChange={(e) => setEditQty(e.target.value)}
                    aria-label={t('lineQuantity')} placeholder={t('lineQuantity')} className={`${input} w-20 text-right`}
                  />
                  <button
                    type="button" disabled={pending || editDesc.trim() === ''} className={smallBtn}
                    onClick={() => run(async () => {
                      const r = await updateVendorThread(projectId, l.id, editDesc, toQty(editQty))
                      if (!r.error) setEditId(null)
                      return r
                    })}
                  >
                    {t('lineSave')}
                  </button>
                  <button type="button" className={smallBtn} onClick={() => setEditId(null)}>{t('lineCancel')}</button>
                </div>
              </li>
            ) : (
              <li key={l.id} className="space-y-0.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-gray-900">
                    {l.quantity !== null && <span className="mr-1 font-medium">{t('lineQty', { count: l.quantity })}</span>}
                    {l.title}
                  </span>
                  <span className="flex items-center gap-2">
                    <button
                      type="button" disabled={pending} className={smallBtn}
                      onClick={() => { setEditId(l.id); setEditDesc(l.title); setEditQty(l.quantity === null ? '' : String(l.quantity)) }}
                    >
                      {t('lineEdit')}
                    </button>
                    <button
                      type="button" disabled={pending} className={smallBtn}
                      onClick={() => run(() => deleteVendorThread(projectId, l.id))}
                    >
                      {t('lineDelete')}
                    </button>
                  </span>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={desc} maxLength={300} onChange={(e) => setDesc(e.target.value)}
          aria-label={t('linePlaceholder')} placeholder={t('linePlaceholder')} className={`${input} min-w-0 flex-1`}
        />
        <input
          type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)}
          aria-label={t('lineQuantity')} placeholder={t('lineQuantity')} className={`${input} w-20 text-right`}
        />
        <button
          type="button" disabled={pending || desc.trim() === ''}
          onClick={() => run(async () => {
            // Check the files first so a bad file doesn't leave a half-made request behind.
            for (const f of files) {
              const problem = await checkAttachment(f, tp)
              if (problem) return { error: `${f.name}: ${problem}` }
            }
            const r = await addVendorThread(projectId, companyId, desc, toQty(qty))
            if (r.error || !r.threadId) return { error: r.error }
            const failed: string[] = []
            for (const f of files) {
              try {
                await uploadProjectDocument(
                  {
                    teamId, projectId, file: f, kind: 'other',
                    label: f.name.replace(/\.(pdf|jpe?g|png|webp)$/i, '').slice(0, 150) || f.name.slice(0, 150),
                    vendorName: null, paymentId: null, rentalCompanyId: companyId, threadId: r.threadId, sharedWithVendor: true,
                  },
                  tp,
                )
              } catch (e) {
                failed.push(`${f.name}: ${e instanceof Error ? e.message : t('filesFailed')}`)
              }
            }
            setDesc(''); setQty(''); setFiles([]); setFileKey((k) => k + 1)
            if (failed.length > 0) router.refresh() // the request exists even though some files failed
            return failed.length > 0 ? { error: `${t('filesFailed')} ${failed.join(' · ')}` } : r
          })}
          className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40"
        >
          {t('lineAdd')}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
        <label className={`${smallBtn} cursor-pointer`}>
          {t('lineAttach')}
          <input
            key={fileKey} type="file" multiple accept={ATTACHMENT_ACCEPT} className="sr-only"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 10))}
          />
        </label>
        <span>{files.length > 0 ? files.map((f) => f.name).join(', ') : t('lineAttachHint')}</span>
      </div>
    </div>
  )
}
