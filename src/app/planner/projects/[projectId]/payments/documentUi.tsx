'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { DbDocumentKind, DbProjectDocument, DbVendorThread } from '@/types/db'
import { uploadProjectDocument } from '@/lib/supabase/paymentQueries'
import { ATTACHMENT_ACCEPT, PROJECT_DOC_KINDS, checkAttachment, formatBytes } from '@/lib/payments'

// Shared by the payments page and the documents section: class strings, the error
// formatter and the PDF upload form (also used for "Update" = upload a new version).

export const input = 'rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900'
export const btn = 'rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
export const btnPrimary = 'rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50'

import { Labelled } from '@/components/Labelled'
export { Labelled }

export function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : fallback
}

export function UploadForm({
  teamId,
  projectId,
  fixedKind,
  paymentId,
  vendorName,
  defaultLabel,
  version,
  vendorChoices,
  threads,
  onUploaded,
  onCancel,
  onError,
}: {
  teamId: string
  projectId: string
  fixedKind?: DbDocumentKind
  paymentId: string | null
  vendorName?: string
  defaultLabel?: string
  /** Upload the next version of an existing document: name, type and vendor are inherited, only the file is chosen. */
  version?: { groupId: string; version: number; label: string; kind: DbDocumentKind; vendorName: string | null }
  /** Venuria vendors tagged on this project: offered as a tag (with optional request thread and share tick). */
  vendorChoices?: { id: string; name: string }[]
  threads?: DbVendorThread[]
  onUploaded: (d: DbProjectDocument) => void
  onCancel: () => void
  onError: (m: string | null) => void
}) {
  const t = useTranslations('Pay')
  const [file, setFile] = useState<File | null>(null)
  const [label, setLabel] = useState(defaultLabel ?? '')
  const [kind, setKind] = useState<DbDocumentKind>(fixedKind ?? 'contract_draft')
  const [vendor, setVendor] = useState(vendorName ?? '')
  // '' = no vendor, OTHER = free-text name, anything else = a Venuria vendor's company id.
  const OTHER = '__other'
  const [vendorPick, setVendorPick] = useState(vendorChoices && vendorChoices.length > 0 ? '' : OTHER)
  const [threadId, setThreadId] = useState('')
  const [share, setShare] = useState(false)
  const tagged = vendorPick !== '' && vendorPick !== OTHER
  const companyThreads = tagged ? (threads ?? []).filter((x) => x.rental_company_id === vendorPick) : []
  const [uploading, setUploading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const pick = async (f: File | null) => {
    setFile(null)
    setFormError(null)
    if (!f) return
    const problem = await checkAttachment(f, t)
    if (problem) return setFormError(problem)
    setFile(f)
    if (!label && !version) setLabel(f.name.replace(/\.(pdf|jpe?g|png|webp)$/i, ''))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!file) return setFormError(t('chooseFileFirst'))
    if (!version && !label.trim()) return setFormError(t('nameDocument'))
    setUploading(true)
    setFormError(null)
    onError(null)
    try {
      const doc = await uploadProjectDocument({
        teamId,
        projectId,
        file,
        kind: version ? version.kind : kind,
        label: version ? version.label : label.trim(),
        vendorName: version ? version.vendorName : vendorPick === OTHER ? vendor.trim() || null : null,
        rentalCompanyId: !version && tagged ? vendorPick : null,
        threadId: !version && tagged && threadId ? threadId : null,
        sharedWithVendor: !version && tagged && share,
        paymentId,
        ...(version ? { versionGroupId: version.groupId, version: version.version } : {}),
      }, t)
      onUploaded(doc)
    } catch (err) {
      setFormError(errMsg(err, t('somethingWrong')))
    } finally {
      setUploading(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      {/* The native file input is hidden on purpose: rendered as-is it is a full-width,
          browser-language control (e.g. "Choose file") where a click anywhere along
          it opens the picker. Only the explicit button below opens it now. */}
      <input
        ref={fileInput}
        type="file"
        accept={ATTACHMENT_ACCEPT}
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null
          // Clear the value so choosing the same file again (after a rejected one) still fires onChange.
          e.target.value = ''
          void pick(f)
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => fileInput.current?.click()} disabled={uploading} className={btn + ' !py-1.5 !text-sm'}>
          {file ? t('changeFile') : t('chooseFile')}
        </button>
        <span className="text-sm text-gray-600" aria-live="polite">
          {file ? `${file.name} · ${formatBytes(file.size)}` : t('noFileChosen')}
        </span>
      </div>
      {!version && (
      <div className="@container"><div className="grid gap-2 @xl:grid-cols-3">
        <Labelled label={t('name')}>
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('namePlaceholder')} className={`${input} w-full`} maxLength={150} />
        </Labelled>
        {!fixedKind && (
          <Labelled label={t('type')}>
            <select value={kind} onChange={(e) => setKind(e.target.value as DbDocumentKind)} className={`${input} w-full`}>
              {PROJECT_DOC_KINDS.map((k) => (
                <option key={k} value={k}>{t(`docKind_${k}`)}</option>
              ))}
            </select>
          </Labelled>
        )}
        {!fixedKind && vendorChoices && vendorChoices.length > 0 && (
          <Labelled label={t('vendorOptional')}>
            <select
              value={vendorPick}
              onChange={(e) => { setVendorPick(e.target.value); setThreadId(''); setShare(false) }}
              className={`${input} w-full`}
            >
              <option value="">{t('vendorNone')}</option>
              {vendorChoices.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
              <option value={OTHER}>{t('vendorOther')}</option>
            </select>
          </Labelled>
        )}
        {!fixedKind && vendorPick === OTHER && (
          <Labelled label={vendorChoices && vendorChoices.length > 0 ? t('vendorNameLabel') : t('vendorOptional')}>
            <input value={vendor} onChange={(e) => setVendor(e.target.value)} className={`${input} w-full`} maxLength={120} />
          </Labelled>
        )}
      </div></div>
      )}
      {!version && tagged && (
        <div className="space-y-2 rounded-lg border border-gray-200 bg-white p-2">
          {companyThreads.length > 0 && (
            <Labelled label={t('threadLabel')}>
              <select value={threadId} onChange={(e) => setThreadId(e.target.value)} className={`${input} w-full sm:w-64`}>
                <option value="">{t('threadNone')}</option>
                {companyThreads.map((x) => (
                  <option key={x.id} value={x.id}>{x.title}</option>
                ))}
              </select>
            </Labelled>
          )}
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="mt-0.5" />
            <span>
              {t('shareWithVendor')}
              <span className="block text-xs text-gray-500">{t('shareHint')}</span>
            </span>
          </label>
        </div>
      )}
      {formError && <p className="text-xs text-red-600">{formError}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={uploading || !file} className={btnPrimary}>{uploading ? t('uploading') : version ? t('uploadAsVersion', { version: version.version }) : t('upload')}</button>
        <button type="button" onClick={onCancel} disabled={uploading} className={btn + ' !py-1.5 !text-sm'}>{t('cancel')}</button>
      </div>
    </form>
  )
}
