'use client'

import { useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import type { DbProjectDocument, DbThreadNote, DbVendorThread } from '@/types/db'
import { getDocumentUrl } from '@/lib/supabase/paymentQueries'
import { describeStagedDocument, uploadVendorDocument } from '@/lib/supabase/vendorDocQueries'
import { removeStagedPdf, uploadDocumentObject } from '@/lib/supabase/paymentQueries'
import { ATTACHMENT_ACCEPT, checkAttachment, detectAttachment, formatBytes } from '@/lib/payments'
import { groupDocuments, type DocGroup } from '@/lib/documents'
import { formatDate } from '@/lib/projectDates'
import { HubIcon } from '@/components/brand/HubIcon'
import { requestBellRefresh } from '@/lib/notifications'
import { vendorAddNote, vendorMarkDocumentOpened, vendorMarkThreadSeen } from '@/app/rental/documents/actions'

const input = 'rounded-xl border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 focus:border-brand-400 focus:outline-none'
const btn = 'rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const btnPrimary = 'rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50'
const KINDS = ['quote', 'contract_draft', 'invoice', 'other'] as const
const badge = {
  pending: 'bg-amber-100 text-amber-800',
  accepted: 'bg-green-100 text-green-800',
  changes_requested: 'bg-blue-100 text-blue-800',
} as const

type Props = {
  projectId: string
  teamId: string
  companyName: string
  threads: DbVendorThread[]
  documents: DbProjectDocument[]
  notes: DbThreadNote[]
}

export default function VendorDocuments({ projectId, teamId, companyName, threads, documents, notes }: Props) {
  const t = useTranslations('VendorDocs')
  const tp = useTranslations('Pay')
  const locale = useLocale() as Locale
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [uploading, setUploading] = useState<{ threadId: string | null; group?: DocGroup } | null>(null)
  const [openThreads, setOpenThreads] = useState<ReadonlySet<string>>(new Set())
  const [draft, setDraft] = useState<Record<string, string>>({})

  const groups = useMemo(() => groupDocuments(documents), [documents])
  const labelOf = useMemo(() => new Map(documents.map((d) => [d.id, d.label])), [documents])
  const day = (d: DbProjectDocument) => formatDate(d.created_at.slice(0, 10), locale)

  const run = async (key: string, fn: () => Promise<void>) => {
    setError(null)
    setBusy(key)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : t('somethingWrong'))
    } finally {
      setBusy(null)
    }
  }

  const openDoc = (d: DbProjectDocument) =>
    run(d.id, async () => {
      if (!d.uploaded_by_vendor) void vendorMarkDocumentOpened(d.id).then(requestBellRefresh)
      const w = window.open('', '_blank')
      try {
        const url = await getDocumentUrl(d.storage_path, tp)
        if (w) {
          w.opener = null
          w.location.href = url
        } else window.location.href = url
      } catch (e) {
        w?.close()
        throw e
      }
    })

  const toggleThread = (id: string, wasOpen: boolean) => {
    if (!wasOpen) void vendorMarkThreadSeen(id).then(requestBellRefresh)
    setOpenThreads((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const send = (threadId: string) =>
    run(threadId, async () => {
      const body = (draft[threadId] ?? '').trim()
      if (!body) return
      const result = await vendorAddNote(projectId, threadId, body)
      if (result.error) throw new Error(result.error)
      setDraft((cur) => ({ ...cur, [threadId]: '' }))
      requestBellRefresh()
      router.refresh()
    })

  const renderGroup = (g: DocGroup) => {
    const d = g.current
    const mine = d.uploaded_by_vendor
    return (
      <li key={g.id} className={`py-3 ${d.status === 'changes_requested' ? '-mx-4 bg-amber-50/60 px-4' : ''}`}>
        <div className="flex items-start gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600"><HubIcon name="documents" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <button onClick={() => openDoc(d)} disabled={busy === d.id} className="text-left text-sm font-medium text-gray-900 hover:text-brand-700 hover:underline">{d.label}</button>
              {g.previous.length > 0 && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-800">v{d.version}</span>}
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">{mine ? t('sentByYou') : t('fromPlanner')}</span>
              {mine && d.status && (
                <span className={`rounded-full px-2 py-0.5 text-[11px] ${badge[d.status]}`}>
                  {d.status === 'pending' ? t('statusPending') : d.status === 'accepted' ? t('statusAccepted') : t('statusChanges')}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-gray-400">{tp(`docKind_${d.kind}` as 'docKind_other')} · {formatBytes(d.size_bytes)} · {day(d)}</p>
            {mine && d.decision_note && <p className="mt-1 text-xs text-gray-600">{t('plannerNote', { note: d.decision_note })}</p>}
            {g.previous.length > 0 && (
              <details className="mt-1 text-xs text-gray-500">
                <summary className="cursor-pointer">{t('previousVersions', { count: g.previous.length })}</summary>
                <ul className="mt-1 space-y-1 border-l-2 border-gray-100 pl-3">
                  {g.previous.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 text-gray-400">
                      <span className="font-medium">v{p.version}</span>
                      <button onClick={() => openDoc(p)} disabled={busy === p.id} className="text-brand-700/80 hover:underline">{t('open')}</button>
                      <span>· {formatBytes(p.size_bytes)} · {day(p)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          {mine && <button onClick={() => setUploading({ threadId: d.thread_id, group: g })} className={`${btn} shrink-0`}>{t('newVersion')}</button>}
        </div>
        {uploading?.group?.id === g.id && (
          <div className="mt-3 rounded-2xl bg-gray-50 px-4 py-3">
            <UploadPanel
              projectId={projectId}
              teamId={teamId}
              companyName={companyName}
              threads={threads}
              fixed={{ threadId: d.thread_id, group: g }}
              onDone={() => { setUploading(null); requestBellRefresh(); router.refresh() }}
              onCancel={() => setUploading(null)}
            />
          </div>
        )}
      </li>
    )
  }

  const noThreadGroups = groups.filter((g) => !g.current.thread_id)
  const waiting = (threadId: string) => {
    const mine = notes.filter((n) => n.thread_id === threadId)
    const lastPlanner = mine.filter((n) => n.side === 'planner').map((n) => n.created_at).sort().pop() ?? ''
    const lastVendor = [
      ...mine.filter((n) => n.side === 'vendor').map((n) => n.created_at),
      ...documents.filter((d) => d.thread_id === threadId && d.uploaded_by_vendor).map((d) => d.created_at),
    ].sort().pop() ?? ''
    return lastPlanner > lastVendor
  }

  const card = 'overflow-hidden rounded-2xl border bg-white shadow-sm'
  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

      {uploading && !uploading.group ? (
        <section className={`${card} border-gray-200`}>
          <h2 className="border-b border-gray-100 px-5 py-3 text-sm font-medium text-gray-900">{t('send')}</h2>
          <div className="bg-gray-50 px-5 py-4">
            <UploadPanel
              key={uploading.threadId ?? 'none'}
              projectId={projectId}
              teamId={teamId}
              companyName={companyName}
              threads={threads}
              presetThreadId={uploading.threadId}
              fixed={null}
              onDone={() => { setUploading(null); requestBellRefresh(); router.refresh() }}
              onCancel={() => setUploading(null)}
            />
          </div>
        </section>
      ) : (
        !uploading && <div className="flex justify-end"><button onClick={() => setUploading({ threadId: null })} className={btnPrimary}>{t('sendButton')}</button></div>
      )}

      {threads.length === 0 && groups.length === 0 && (
        <p className="rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-8 text-center text-sm text-gray-500">{t('nothingYet')}</p>
      )}

      {threads.map((th) => {
        const isOpen = openThreads.has(th.id)
        const mine = notes.filter((n) => n.thread_id === th.id)
        const docs = groups.filter((g) => g.current.thread_id === th.id)
        const wait = waiting(th.id)
        return (
          <section key={th.id} className={`${card} ${wait ? 'border-amber-200 bg-amber-50/50' : 'border-gray-200'}`}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => toggleThread(th.id, isOpen)}
              className="flex w-full flex-wrap items-center gap-x-2.5 gap-y-1 px-5 py-3.5 text-left"
            >
              <svg aria-hidden viewBox="0 0 20 20" className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${isOpen ? 'rotate-90' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4l6 6-6 6" /></svg>
              {th.quantity !== null && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-800">{th.quantity}×</span>}
              <span className="font-medium text-gray-900">{th.title}</span>
              <span className="text-xs text-gray-400">{t('docCount', { count: docs.length })} · {t('noteCount', { count: mine.length })}</span>
              {wait && <span className="ml-auto rounded-full bg-amber-100 px-2.5 py-0.5 text-xs text-amber-800">{t('waitingForYou')}</span>}
            </button>
            <div className="border-t border-gray-100 px-5">
              {docs.length > 0 && <ul className="divide-y divide-gray-100">{docs.map(renderGroup)}</ul>}
              <div className="py-3">
                <button type="button" onClick={() => setUploading({ threadId: th.id })} className={btn}>+ {t('sendInThread')}</button>
              </div>
            </div>
            {isOpen && (
              <div className="space-y-3 border-t border-gray-100 bg-white/60 px-5 py-4">
                {mine.length === 0 ? (
                  <p className="text-xs text-gray-400">{t('noNotes')}</p>
                ) : (
                  <ul className="space-y-2">
                    {mine.map((n) => {
                      const doc = n.document_id ? labelOf.get(n.document_id) ?? t('aDocument') : null
                      const when = new Date(n.created_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
                      const own = n.side === 'vendor'
                      return (
                        <li key={n.id} className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm ${own ? 'ml-auto rounded-tr-md bg-brand-50' : 'mr-auto rounded-tl-md bg-gray-100'}`}>
                          <p className="text-[11px] text-gray-500">{n.author_name} · {when}</p>
                          {n.kind === 'decision' && doc && (
                            <p className="mt-0.5 text-xs font-medium text-gray-700">{t(n.decision === 'accepted' ? 'decisionAccepted' : 'decisionChanges', { doc })}</p>
                          )}
                          {n.body && <p className="mt-0.5 whitespace-pre-wrap text-gray-900">{n.body}</p>}
                        </li>
                      )
                    })}
                  </ul>
                )}
                <div className="flex items-end gap-2">
                  <textarea
                    value={draft[th.id] ?? ''}
                    onChange={(e) => setDraft((cur) => ({ ...cur, [th.id]: e.target.value }))}
                    maxLength={1000}
                    rows={2}
                    placeholder={t('noteInput')}
                    aria-label={t('noteInput')}
                    className={`${input} min-w-0 flex-1 resize-none !rounded-2xl`}
                  />
                  <button onClick={() => send(th.id)} disabled={busy === th.id || (draft[th.id] ?? '').trim() === ''} className={btnPrimary}>{t('sendNote')}</button>
                </div>
              </div>
            )}
          </section>
        )
      })}

      {noThreadGroups.length > 0 && (
        <section className={`${card} border-gray-200 px-5`}>
          <h2 className="pt-3.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('otherDocs')}</h2>
          <ul className="divide-y divide-gray-100">{noThreadGroups.map(renderGroup)}</ul>
        </section>
      )}
    </div>
  )
}

function UploadPanel({
  projectId,
  teamId,
  companyName,
  threads,
  presetThreadId,
  fixed,
  onDone,
  onCancel,
}: {
  projectId: string
  teamId: string
  companyName: string
  threads: DbVendorThread[]
  presetThreadId?: string | null
  /** Set for "new version": name, type and thread come from the document being updated. */
  fixed: { threadId: string | null; group: DocGroup } | null
  onDone: () => void
  onCancel: () => void
}) {
  const t = useTranslations('VendorDocs')
  const tp = useTranslations('Pay')
  const [file, setFile] = useState<File | null>(null)
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState<(typeof KINDS)[number]>('quote')
  const [threadId, setThreadId] = useState(fixed?.threadId ?? presetThreadId ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  // "Read with AI" uploads the PDF first. Until Send, that file is only a staged object the vendor may delete.
  const [staged, setStaged] = useState<string | null>(null)
  const [isPdf, setIsPdf] = useState(false)
  const [reading, setReading] = useState(false)
  const [aiNote, setAiNote] = useState<string | null>(null)

  const dropStaged = async (path: string | null) => {
    if (path) await removeStagedPdf(path)
  }

  const pick = async (f: File | null) => {
    const old = staged
    setStaged(null)
    setAiNote(null)
    void dropStaged(old)
    setFile(null)
    setIsPdf(false)
    setErr(null)
    if (!f) return
    const problem = await checkAttachment(f, tp)
    if (problem) return setErr(problem)
    setFile(f)
    setIsPdf((await detectAttachment(f))?.ext === 'pdf')
    if (!label && !fixed) setLabel(f.name.replace(/\.(pdf|jpe?g|png|webp)$/i, ''))
  }

  const readWithAi = async () => {
    if (!file) return
    setReading(true)
    setErr(null)
    setAiNote(null)
    try {
      const path = staged ?? (await uploadDocumentObject(teamId, projectId, file, tp))
      setStaged(path)
      const d = await describeStagedDocument(path, tp)
      if (d.label) setLabel(d.label)
      if (d.kind) setKind(d.kind)
      setAiNote(d.label || d.kind ? t('aiFilled') : t('aiNothing'))
    } catch (e) {
      setErr(e instanceof Error ? e.message : tp('somethingWrong'))
    } finally {
      setReading(false)
    }
  }

  const cancel = () => {
    void dropStaged(staged)
    onCancel()
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return setErr(tp('chooseFileFirst'))
    if (!fixed && !label.trim()) return setErr(tp('nameDocument'))
    setBusy(true)
    setErr(null)
    try {
      await uploadVendorDocument(
        {
          teamId,
          projectId,
          file,
          kind: fixed ? (fixed.group.current.kind as (typeof KINDS)[number]) : kind,
          label: fixed ? fixed.group.current.label : label.trim(),
          threadId: fixed ? null : threadId || null,
          versionGroupId: fixed ? fixed.group.id : null,
          stagedPath: staged,
        },
        tp,
      )
      onDone()
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : typeof e2 === 'object' && e2 && 'message' in e2 ? String((e2 as { message: unknown }).message) : tp('somethingWrong'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input
        ref={fileInput}
        type="file"
        accept={ATTACHMENT_ACCEPT}
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null
          e.target.value = ''
          void pick(f)
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => fileInput.current?.click()} disabled={busy} className={`${btn} !py-1.5 !text-sm`}>
          {file ? tp('changeFile') : tp('chooseFile')}
        </button>
        <span className="text-sm text-gray-600" aria-live="polite">{file ? `${file.name} · ${formatBytes(file.size)}` : tp('noFileChosen')}</span>
        {!fixed && file && isPdf && (
          <button type="button" onClick={readWithAi} disabled={busy || reading} className={`${btn} !py-1.5 !text-sm`}>
            {reading ? t('aiReading') : t('aiRead')}
          </button>
        )}
      </div>
      {aiNote && <p className="text-xs text-gray-500">{aiNote}</p>}
      {!fixed && (
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="block text-xs text-gray-600">
            {t('vendorBox')}
            <input value={companyName} readOnly aria-readonly="true" className={`${input} mt-1 w-full bg-gray-100 text-gray-600`} />
          </label>
          <label className="block text-xs text-gray-600">
            {tp('name')}
            <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={150} className={`${input} mt-1 w-full`} />
          </label>
          <label className="block text-xs text-gray-600">
            {tp('type')}
            <select value={kind} onChange={(e) => setKind(e.target.value as (typeof KINDS)[number])} className={`${input} mt-1 w-full`}>
              {KINDS.map((k) => <option key={k} value={k}>{tp(`docKind_${k}` as 'docKind_other')}</option>)}
            </select>
          </label>
          {threads.length > 0 && (
            <label className="block text-xs text-gray-600">
              {t('thread')}
              <select value={threadId} onChange={(e) => setThreadId(e.target.value)} className={`${input} mt-1 w-full`}>
                <option value="">{t('noThread')}</option>
                {threads.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {fixed && <p className="text-xs text-gray-500">{t('newVersionHint', { label: fixed.group.current.label, next: fixed.group.current.version + 1 })}</p>}
      {err && <p className="text-xs text-red-600">{err}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !file} className={btnPrimary}>{busy ? tp('uploading') : t('sendNow')}</button>
        <button type="button" onClick={cancel} disabled={busy} className={`${btn} !py-1.5 !text-sm`}>{tp('cancel')}</button>
      </div>
    </form>
  )
}
