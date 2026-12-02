'use client'

import { useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import type { DbDocumentKind, DbProjectPayment } from '@/types/db'
import { PROJECT_DOC_KINDS, formatBytes } from '@/lib/payments'
import {
  EMPTY_DRAFT,
  currencyMismatch,
  describeExtracted,
  draftFromExtracted,
  validateDraft,
  type DraftField,
  type ExtractedPayment,
  type FromPdf,
  type PaymentDraft,
} from '@/lib/pdfPayments'
import { removeStagedPdf, type PaymentInput, type PaymentPart } from '@/lib/supabase/paymentQueries'
import { btn, btnPrimary, errMsg, input } from './documentUi'
import { PaymentFields } from './PaymentFields'
import { fileLabel, stagePdf, type StagedPdf } from './pdfStaging'
import { SplitEditor, validateSplit, type SplitRow } from './SplitEditor'

const SPLIT_HIDDEN: ReadonlySet<DraftField> = new Set<DraftField>(['amount', 'dueDate'])

/** A PDF staged in the bucket that will be attached to the payment when the form is saved. */
export type PendingPdf = { path: string; size: number; label: string; kind: DbDocumentKind }

export default function PaymentForm({
  initial,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
  fill,
  onSubmitSplit,
  currency,
}: {
  initial?: DbProjectPayment
  submitLabel: string
  busy: boolean
  onSubmit: (v: PaymentInput, pdf?: PendingPdf) => void
  onCancel: () => void
  /** Set (edit mode) to offer "Fill from PDF". */
  fill?: { teamId: string; projectId: string; currency: string; eventDate: string | null }
  /** Set (new payment) to offer "Split into several payments"; receives the details and the instalments. */
  onSubmitSplit?: (v: Omit<PaymentInput, 'amount' | 'dueDate'>, parts: PaymentPart[]) => void
  currency?: string
}) {
  const t = useTranslations('Pay')
  const tDates = useTranslations('Dates')
  const locale = useLocale() as Locale
  const [draft, setDraft] = useState<PaymentDraft>(
    initial
      ? { vendor: initial.vendor_name, label: initial.label, amount: String(initial.amount), dueDate: initial.due_date, notes: initial.notes ?? '' }
      : EMPTY_DRAFT,
  )
  const [from, setFrom] = useState<FromPdf>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [split, setSplit] = useState(false)
  const [rows, setRows] = useState<SplitRow[]>([{ amount: '', dueDate: '', notes: '' }, { amount: '', dueDate: '', notes: '' }])

  const [staged, setStaged] = useState<StagedPdf | null>(null)
  const [reading, setReading] = useState(false)
  const [pick, setPick] = useState(0)
  const [dueText, setDueText] = useState<string | null>(null)
  const [dueCalc, setDueCalc] = useState<string | null>(null)
  const [pdfKind, setPdfKind] = useState<DbDocumentKind>('invoice')
  const [pdfLabel, setPdfLabel] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  const change = (field: DraftField, v: string) => {
    setDraft((d) => ({ ...d, [field]: v }))
    setFrom((f) => {
      if (f[field] === undefined) return f
      const { [field]: _removed, ...rest } = f
      void _removed
      return rest
    })
  }

  /** Copies what the PDF provided into the form; fields the PDF did not provide keep their current value. */
  const apply = (p: ExtractedPayment) => {
    const { draft: d, from: f, dueCalc: calc } = draftFromExtracted(p, fill?.eventDate ?? null, { t, tDates, locale })
    setDraft((cur) => ({
      ...cur,
      vendor: d.vendor || cur.vendor,
      label: d.label || cur.label,
      amount: d.amount || cur.amount,
      dueDate: d.dueDate || cur.dueDate,
    }))
    setFrom(f)
    setDueText(p.dueText)
    setDueCalc(calc)
  }

  const choosePdf = async (file: File | null) => {
    if (!file || !fill) return
    setFormError(null)
    setReading(true)
    try {
      const next = await stagePdf(file, fill.teamId, fill.projectId, t)
      if (staged) void removeStagedPdf(staged.path) // replaced
      setStaged(next)
      setPdfLabel(fileLabel(next.fileName))
      setPick(0)
      if (next.result && next.result.payments.length > 0) apply(next.result.payments[0])
    } catch (e) {
      setFormError(errMsg(e, t('somethingWrong')))
    } finally {
      setReading(false)
    }
  }

  const cancel = () => {
    if (staged) void removeStagedPdf(staged.path)
    onCancel()
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (split && onSubmitSplit) {
      if (!draft.vendor.trim()) return setFormError(t('enterVendor'))
      if (!draft.label.trim()) return setFormError(t('enterLabel'))
      const s = validateSplit(rows, null, t)
      if ('error' in s) return setFormError(s.error)
      setFormError(null)
      const general = draft.notes.trim() || null
      return onSubmitSplit({ vendorName: draft.vendor.trim(), label: draft.label.trim(), notes: general }, s.parts.map((p) => ({ ...p, notes: p.notes ?? general })))
    }
    const v = validateDraft(draft, t)
    if ('error' in v) return setFormError(v.error)
    setFormError(null)
    onSubmit(v.input, staged ? { path: staged.path, size: staged.size, label: pdfLabel.trim() || fileLabel(staged.fileName), kind: pdfKind } : undefined)
  }

  const found = staged?.result?.payments ?? []

  return (
    <form onSubmit={submit} className="space-y-2">
      {fill && (
        <div className="space-y-2">
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            hidden
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null
              e.target.value = ''
              void choosePdf(f)
            }}
          />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => fileInput.current?.click()} disabled={reading || busy} className={btn}>
              {reading ? t('readingPdf') : staged ? t('useDifferentPdf') : t('fillFromPdf')}
            </button>
            {staged && !reading && (
              <span className="text-xs text-gray-500">{staged.fileName} · {formatBytes(staged.size)}</span>
            )}
          </div>

          {staged && !reading && (
            <div className="space-y-1.5 rounded-lg border border-gray-200 bg-white p-2 text-xs text-gray-600">
              {staged.readError && (
                <p className="text-amber-700">{t('couldNotReadForm', { error: staged.readError })}</p>
              )}
              {staged.result && found.length === 0 && (
                <p className="text-amber-700">{t('noneFoundForm')}</p>
              )}
              {staged.result && currencyMismatch(staged.result.currency, fill.currency) && (
                <p className="text-amber-700">
                  {t('currencyMismatchForm', { pdf: staged.result.currency ?? '', project: fill.currency })}
                </p>
              )}
              {found.length > 1 && (
                <label className="flex flex-wrap items-center gap-2">
                  {t('pdfListsN', { count: found.length })}
                  <select
                    value={pick}
                    onChange={(e) => {
                      const i = Number(e.target.value)
                      setPick(i)
                      apply(found[i])
                    }}
                    className={input}
                  >
                    {found.map((p, i) => (
                      <option key={i} value={i}>{describeExtracted(p, i, t)}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <span>{t('attachPdfAs')}</span>
                <select value={pdfKind} onChange={(e) => setPdfKind(e.target.value as DbDocumentKind)} aria-label={t('pdfType')} className={input}>
                  {[...PROJECT_DOC_KINDS, 'receipt' as const].map((k) => (
                    <option key={k} value={k}>{t(`docKind_${k}`)}</option>
                  ))}
                </select>
                <input value={pdfLabel} onChange={(e) => setPdfLabel(e.target.value)} aria-label={t('pdfName')} placeholder={t('pdfName')} maxLength={150} className={`${input} min-w-48 flex-1`} />
              </div>
            </div>
          )}
        </div>
      )}

      <PaymentFields value={draft} onChange={change} from={from} dueText={dueText} dueCalc={dueCalc} hide={split ? SPLIT_HIDDEN : undefined} />

      {onSubmitSplit && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} />
            {t('splitIntoSeveral')}
          </label>
          {split && <SplitEditor rows={rows} onChange={setRows} total={null} currency={currency ?? ''} />}
        </div>
      )}

      {formError && <p className="text-xs text-red-600">{formError}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy || reading} className={btnPrimary}>{busy ? t('saving') : submitLabel}</button>
        <button type="button" onClick={cancel} disabled={busy} className={btn + ' !py-1.5 !text-sm'}>{t('cancel')}</button>
      </div>
    </form>
  )
}
