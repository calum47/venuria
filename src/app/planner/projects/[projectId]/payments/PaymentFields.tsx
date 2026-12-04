'use client'

import type { DraftField, FromPdf, PaymentDraft } from '@/lib/pdfPayments'
import { useId } from 'react'
import { useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import { DateField } from '@/components/DateField'
import { VendorCombo } from './VendorCombo'
import { input } from './documentUi'
import { ForField } from './ForField'

type FieldLabel = 'fieldVendor' | 'fieldFor' | 'fieldAmount' | 'fieldDueDate'
type FieldPlaceholder = '' | 'fieldForPlaceholder' | 'datePlaceholder'
const FIELDS: { field: DraftField; label: FieldLabel; placeholder: FieldPlaceholder; extra?: Record<string, string> }[] = [
  { field: 'vendor', label: 'fieldVendor', placeholder: '' },
  { field: 'label', label: 'fieldFor', placeholder: 'fieldForPlaceholder' },
  { field: 'amount', label: 'fieldAmount', placeholder: '', extra: { inputMode: 'decimal' } },
  { field: 'dueDate', label: 'fieldDueDate', placeholder: 'datePlaceholder' },
]

/**
 * The four payment fields + notes, controlled. Fields the PDF filled are tinted blue and tagged
 * "from PDF"; fields it could not find are tinted amber so the gap is obvious while reviewing.
 * `from` entries are dropped by the parent as soon as the person edits that field.
 */
export function PaymentFields({
  value,
  onChange,
  from,
  notFound,
  dueText,
  dueCalc,
  hide,
}: {
  value: PaymentDraft
  onChange: (field: DraftField, v: string) => void
  from?: FromPdf
  notFound?: ReadonlySet<DraftField>
  /** The due date as written in the PDF when it was relative ("30 days before the event"). */
  dueText?: string | null
  /** How the due date was worked out from a relative wording + the event date (or why it could not be). */
  dueCalc?: string | null
  /** Fields left out (the amount and due date while a new payment is split into instalments). */
  hide?: ReadonlySet<DraftField>
}) {
  const t = useTranslations('Pay')
  const tip = useTranslations('Tips')
  const uid = useId()
  const hints = [...new Set(Object.values(from ?? {}))]
  return (
    // Columns follow the space the fields get (a side panel or the full-width review), not the screen.
    <div className="@container space-y-2">
      <div className="grid gap-2 @md:grid-cols-2 @3xl:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
        {FIELDS.filter((f) => !hide?.has(f.field)).map(({ field, label, placeholder, extra }) => {
          const fromPdf = from?.[field] !== undefined
          const missing = !fromPdf && notFound?.has(field) && value[field] === ''
          const tint = fromPdf ? ' !border-blue-300 bg-blue-50' : missing ? ' !border-amber-300 bg-amber-50' : ''
          return (
            <div key={field} className="min-w-0">
              <label htmlFor={`${uid}-${field}`} className="mb-0.5 flex items-center gap-1 text-[11px] text-gray-500">
                {t(label)}
                {field === 'vendor' && <InfoTip text={tip('payVendor')} />}
                {field === 'label' && <InfoTip text={tip('payFor')} />}
                {fromPdf && <span className="rounded-lg bg-blue-100 px-1 text-blue-700">{t('fromPdf')}</span>}
                {missing && <span className="rounded-lg bg-amber-100 px-1 text-amber-700">{t('notFoundEnter')}</span>}
              </label>
              {field === 'dueDate' ? (
                <DateField id={`${uid}-${field}`} value={value.dueDate} onChange={(iso) => onChange('dueDate', iso)} className={`${input}${tint}`} />
              ) : field === 'label' ? (
                <ForField id={`${uid}-${field}`} value={value.label} onChange={(v) => onChange('label', v)} placeholder={t('fieldForPlaceholder')} className={tint} />
              ) : field === 'vendor' ? (
                <VendorCombo id={`${uid}-${field}`} value={value.vendor} onChange={(v) => onChange('vendor', v)} className={tint} />
              ) : (
                <input
                  id={`${uid}-${field}`}
                  value={value[field]}
                  onChange={(e) => onChange(field, e.target.value)}
                  placeholder={placeholder ? t(placeholder) : ''}
                  className={`${input} w-full${tint}`}
                  {...extra}
                />
              )}
            </div>
          )
        })}
      </div>
      <div>
        <label htmlFor={`${uid}-notes`} className="mb-0.5 block text-[11px] text-gray-500">{t('notesOptional')}</label>
        <input
          id={`${uid}-notes`}
          value={value.notes}
          onChange={(e) => onChange('notes', e.target.value)}
          placeholder={t('notesPlaceholder')}
          className={`${input} w-full`}
          maxLength={500}
        />
      </div>
      {dueCalc && <p className="text-xs text-blue-700">{dueCalc}</p>}
      {dueText && !dueCalc && !value.dueDate && (
        <p className="text-xs text-amber-700">{t('pdfDueAs', { text: dueText })}</p>
      )}
      {hints.length > 0 && (
        <p className="text-xs text-gray-500">
          {t('foundInPdf', { hints: hints.map((h) => `«${h}»`).join(' · ') })}
        </p>
      )}
    </div>
  )
}

