'use client'

import { useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { formatBytes, PROJECT_DOC_KINDS } from '@/lib/payments'
import { FileIcon } from '@/components/ui/icons'
import { supabase } from '@/lib/supabase/client'
import { deleteLibraryDoc, finishLibraryUpload, openLibraryDoc, setLibraryAutoAdd, startLibraryUpload } from '../actions'

export type LibraryDocView = { id: string; label: string; kind: string; sizeBytes: number; autoAdd: boolean }

const BUCKET = 'project-documents'
const field = 'rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900'

/** The vendor's standard documents (Leads and Managers): upload a PDF or image, open, auto-add to new weddings, remove. */
export default function VendorDocs({ vendorId, docs }: { vendorId: string; docs: LibraryDocView[] }) {
  const t = useTranslations('VendorLibrary')
  const tPay = useTranslations('Pay')
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [label, setLabel] = useState('')
  const [kind, setKind] = useState('other')
  const [uploading, setUploading] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const run = (fn: () => Promise<{ error: string } | { success: true } | void>) =>
    start(async () => {
      setError(null)
      const r = await fn()
      if (r && 'error' in r && r.error) setError(r.error)
      else router.refresh()
    })

  const pick = (f: File | null) => {
    setError(null)
    setFile(f)
    if (f) setLabel(f.name.replace(/\.[^.]+$/, ''))
  }

  const upload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return
    setUploading(true)
    setError(null)
    try {
      const slot = await startLibraryUpload(vendorId, file.type, file.size)
      if ('error' in slot) return setError(slot.error)
      const { error: upErr } = await supabase.storage.from(BUCKET).uploadToSignedUrl(slot.path, slot.token, file, { contentType: file.type })
      if (upErr) return setError(t('couldNotSave'))
      const r = await finishLibraryUpload(vendorId, slot.path, label, kind)
      if ('error' in r) return setError(r.error)
      setFile(null)
      setLabel('')
      setKind('other')
      if (input.current) input.current.value = ''
      router.refresh()
    } finally {
      setUploading(false)
    }
  }

  const open = (id: string) =>
    run(async () => {
      const r = await openLibraryDoc(id)
      if ('error' in r) return r
      window.open(r.url, '_blank', 'noopener')
    })

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold text-gray-900">{t('documents')}</h2>
        <label className="cursor-pointer rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-sm text-brand-800 hover:bg-brand-100">
          + {t('upload')}
          <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
        </label>
      </div>

      {file && (
        <form onSubmit={upload} className="mt-3 flex flex-wrap items-end gap-2 rounded-xl bg-gray-50 p-3">
          <label className="min-w-0 flex-1 text-xs text-gray-500">
            {t('docName')}
            <input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} required className={`${field} mt-1 w-full`} />
          </label>
          <label className="text-xs text-gray-500">
            {t('docType')}
            <select value={kind} onChange={(e) => setKind(e.target.value)} className={`${field} mt-1 block`}>
              {PROJECT_DOC_KINDS.map((k) => <option key={k} value={k}>{tPay(`docKind_${k}` as 'docKind_other')}</option>)}
            </select>
          </label>
          <button disabled={uploading || !label.trim()} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">
            {uploading ? t('uploading') : t('save')}
          </button>
          <button type="button" onClick={() => { pick(null); if (input.current) input.current.value = '' }} className="px-1 py-1.5 text-sm text-gray-500 hover:text-gray-900">{t('cancel')}</button>
          <p className="w-full truncate text-xs text-gray-400">{file.name} · {formatBytes(file.size)}</p>
        </form>
      )}

      {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}

      {docs.length === 0 ? (
        !file && <p className="mt-3 text-sm text-gray-400">{t('noDocsYet')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-gray-100">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50"><FileIcon className="h-4 w-4 text-brand-600" /></span>
              <div className="min-w-0 flex-1">
                <button onClick={() => open(d.id)} disabled={pending} className="max-w-full truncate text-left font-medium text-gray-900 hover:text-brand-600 hover:underline">{d.label}</button>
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
  )
}
