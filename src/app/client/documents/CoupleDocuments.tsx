'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { supabase } from '@/lib/supabase/client'
import { DOCUMENTS_BUCKET } from '@/lib/payments'
import { documentUrl, prepareProofUpload, registerProof } from '../actions'

export type CouplePayment = { id: string; vendor: string; label: string; amount: string; due: string; paid: boolean; proofSent: boolean }
export type CoupleDoc = { id: string; paymentId: string | null; label: string; vendor: string | null; date: string; mine: boolean }

export default function CoupleDocuments({ payments, docs }: { payments: CouplePayment[]; docs: CoupleDoc[] }) {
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
  const docList = (list: CoupleDoc[]) => (
    <ul className="space-y-1">
      {list.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
          <span aria-hidden>📄</span>
          <button type="button" onClick={() => open(d.id)} className="text-left text-brand-700 hover:underline">{d.label}</button>
          <span className="text-gray-400">{[d.vendor, d.date, d.mine ? t('uploadedByYou') : null].filter(Boolean).join(' · ')}</span>
        </li>
      ))}
    </ul>
  )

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

      <section className="space-y-2">
        <h2 className="text-lg font-medium text-gray-900">{t('payments')}</h2>
        {payments.length === 0 ? (
          <p className="text-sm text-gray-500">{t('noSharedPayments')}</p>
        ) : (
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
            {payments.map((p) => (
              <li key={p.id} className="space-y-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span className="min-w-0 flex-1"><span className="font-medium text-gray-900">{p.vendor}</span> — {p.label}</span>
                  <span className="font-medium tabular-nums text-gray-900">{p.amount}</span>
                  <span className="text-xs text-gray-500">{t('dueOn', { date: p.due })}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] ${p.paid ? 'bg-emerald-50 text-emerald-800' : p.proofSent ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-700'}`}>
                    {p.paid ? t('paid') : p.proofSent ? t('proofWaiting') : t('notPaid')}
                  </span>
                </div>
                {docsOf(p.id).length > 0 && docList(docsOf(p.id))}
                {!p.paid && (
                  <button type="button" disabled={busy === p.id} onClick={() => { setForPayment(p.id); fileInput.current?.click() }} className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                    {busy === p.id ? t('uploading') : t('uploadProof')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium text-gray-900">{t('documents')}</h2>
        {docsOf(null).length === 0 ? <p className="text-sm text-gray-500">{t('noSharedDocuments')}</p> : <div className="rounded-2xl border border-gray-200 bg-white p-4">{docList(docsOf(null))}</div>}
      </section>
    </div>
  )
}
