'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { setPaymentPaid } from '@/lib/supabase/paymentQueries'
import { todayIso } from '@/lib/projectDates'

/** "Mark paid" on an overdue payment in Needs attention: two taps (Mark paid, Confirm), paid today. Same write as the Payments page. */
export default function MarkPaidButton({ paymentId }: { paymentId: string }) {
  const t = useTranslations('Pay')
  const tc = useTranslations('Common')
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState(false)
  const [pending, startTransition] = useTransition()
  const btn = 'rounded-full border border-gray-200 bg-white px-2.5 py-0.5 text-[11px] text-gray-700 hover:bg-gray-50 disabled:opacity-40'

  if (!confirming) return <button type="button" onClick={() => setConfirming(true)} className={btn}>{t('markPaid')}</button>
  return (
    <span className="flex items-center gap-1.5">
      {error && <span role="alert" className="text-[11px] text-red-600">{t('markPaidFailed')}</span>}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setError(false)
            try {
              await setPaymentPaid(paymentId, todayIso())
              router.refresh()
            } catch {
              setError(true)
            }
          })
        }
        className={`${btn} border-brand-600 bg-brand-600 text-white hover:bg-brand-700`}
      >
        {t('confirm')}
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="text-[11px] text-gray-500 hover:text-gray-800">{tc('cancel')}</button>
    </span>
  )
}
