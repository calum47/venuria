'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { supabase } from '@/lib/supabase/client'
import { DOCUMENTS_BUCKET } from '@/lib/payments'
import { documentUrl, prepareProofUpload, registerProof } from '../actions'

export type CouplePayment = { id: string; vendor: string; label: string; amount: string; due: string; dueIso: string; dueDay: string; dueMonth: string; paid: boolean; proofSent: boolean }
export type CoupleDoc = { id: string; paymentId: string | null; label: string; vendor: string | null; date: string; mine: boolean }

export default function CoupleDocuments({ payments, docs, summary, today }: { payments: CouplePayment[]; docs: CoupleDoc[]; summary: { paid: string; toPay: string }; today: string }) {
  const t = useTranslations('CoupleArea')
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [forPayment, setForPayment] = useState<string | null>(null)

  const open = async (id: string) => {
    setError(null)
    const w = window.open('', '_blank')
    const r = await documentUrl(id)
    if (!r.ok) {
      w?.close()
      return setError(r.error)
    }
    if (w) {
      w.opener = null
      w.location.href = r.url
    } else window.location.assign(r.url)
  }

  const upload = async (paymentId: string, file: File) => {
    setError(null)
    setNote(null)
    setBusy(paymentId)
    try {
      const prep = await prepareProofUpload(paymentId, file.type, file.size)
      if (!prep.ok) throw new Error(prep.error)
      const { error: upErr } = await supabase.storage.from(DOCUMENTS_BUCKET).uploadToSignedUrl(prep.path, prep.token, file, { contentType: file.type })
      if (upErr) throw new Error(t('uploadFailed'))
      const done = await registerProof(paymentId, prep.path, file.size, file.name.replace(/\.[^.]+$/, ''))
      if (!done.ok) throw new Error(done.error)
      setNote(t('proofSent'))
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('somethingWrong'))
    } finally {
      setBusy(null)
    }
  }

  const docsOf = (paymentId: string | null) => docs.filter((d) => d.paymentId === paymentId)
  const toPay = payments.filter((p) => !p.paid)
  const paid = payments.filter((p) => p.paid)

  const fileChip = (d: CoupleDoc) => (
    <button key={d.id} type="button" onClick={() => open(d.id)} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700 hover:border-brand-200 hover:text-brand-800" title={[d.vendor, d.date, d.mine ? t('uploadedByYou') : null].filter(Boolean).join(' · ')}>
      <FileIcon className="h-3.5 w-3.5 shrink-0 text-brand-500" />
      <span className="truncate">{d.label}</span>
      {d.mine && <span className="shrink-0 text-gray-400">· {t('uploadedByYou')}</span>}
    </button>
  )

  const paymentRow = (p: CouplePayment) => {
    const overdue = !p.paid && !p.proofSent && p.dueIso < today
    const files = docsOf(p.id)
    return (
      <li key={p.id} className="flex gap-3 px-3 py-3 sm:gap-4 sm:px-4">
        <span className={`flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-center leading-none ${p.paid ? 'bg-gray-50 text-gray-400' : overdue ? 'bg-red-50 text-red-700' : 'bg-brand-50 text-brand-800'}`} aria-hidden>
          <span className="text-lg font-semibold tabular-nums">{p.dueDay}</span>
          <span className="mt-0.5 text-[10px] uppercase tracking-wide">{p.dueMonth}</span>
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-medium text-gray-900">{p.vendor}</span>
              <span className="block text-gray-600">{p.label}</span>
            </span>
            <span className="text-right">
              <span className={`block text-sm font-medium tabular-nums ${p.paid ? 'text-gray-500' : 'text-gray-900'}`}>{p.amount}</span>
              <span className="block text-[11px] text-gray-500">{t('dueOn', { date: p.due })}</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2 py-0.5 text-[11px] ${p.paid ? 'bg-emerald-50 text-emerald-800' : p.proofSent ? 'bg-amber-50 text-amber-800' : overdue ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-700'}`}>
              {p.paid ? t('paid') : p.proofSent ? t('proofWaiting') : overdue ? t('overdue') : t('notPaid')}
            </span>
            {files.map(fileChip)}
            {!p.paid && (
              <button type="button" disabled={busy === p.id} onClick={() => { setForPayment(p.id); fileInput.current?.click() }} className="rounded-full border border-brand-200 px-2.5 py-0.5 text-[11px] font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-50">
                {busy === p.id ? t('uploading') : `↑ ${t('uploadProof')}`}
              </button>
            )}
          </div>
        </div>
      </li>
    )
  }

  return (
    <div className="space-y-6">
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/webp"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f && forPayment) void upload(forPayment, f)
        }}
      />
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {note && <p role="status" className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{note}</p>}

      {payments.length > 0 && (
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <dt className="text-[11px] uppercase tracking-wide text-gray-500">{t('sharedToPay')}</dt>
            <dd className="mt-1 font-serif font-semibold text-3xl tabular-nums lining-nums text-gray-900">{summary.toPay}</dd>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <dt className="text-[11px] uppercase tracking-wide text-gray-500">{t('sharedPaid')}</dt>
            <dd className="mt-1 font-serif font-semibold text-3xl tabular-nums lining-nums text-gray-900">{summary.paid}</dd>
          </div>
        </dl>
      )}

      <section className="space-y-2">
        <h2 className="text-2xl text-gray-900">{t('payments')}</h2>
        {payments.length === 0 ? (
          <p className="rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-500">{t('noSharedPayments')}</p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
            {toPay.length > 0 && (
              <>
                <p className="border-b border-gray-100 bg-gray-50/60 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-500">{t('stillToPay', { count: toPay.length })}</p>
                <ul className="divide-y divide-gray-100">{toPay.map(paymentRow)}</ul>
              </>
            )}
            {paid.length > 0 && (
              <>
                <p className={`border-b border-gray-100 bg-gray-50/60 px-4 py-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-500 ${toPay.length ? 'border-t' : ''}`}>{t('alreadyPaid', { count: paid.length })}</p>
                <ul className="divide-y divide-gray-100">{paid.map(paymentRow)}</ul>
              </>
            )}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl text-gray-900">{t('documents')}</h2>
        {docsOf(null).length === 0 ? (
          <p className="rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-500">{t('noSharedDocuments')}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {docsOf(null).map((d) => (
              <li key={d.id}>
                <button type="button" onClick={() => open(d.id)} className="flex w-full items-center gap-3 rounded-2xl border border-gray-200 bg-white p-3 text-left hover:border-brand-200 hover:shadow-sm">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50"><FileIcon className="h-5 w-5 text-brand-600" /></span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-gray-900">{d.label}</span>
                    <span className="block truncate text-xs text-gray-500">{[d.vendor, d.date, d.mine ? t('uploadedByYou') : null].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function FileIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </svg>
  )
}
