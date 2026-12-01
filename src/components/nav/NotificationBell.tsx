'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import { getBell, markPaymentsSeen } from '@/app/planner/notificationActions'
import { BELL_REFRESH_EVENT, EMPTY_BELL, paymentWhen, type BellData } from '@/lib/notifications'
import { formatMoney } from '@/lib/payments'
import { formatDate } from '@/lib/projectDates'
import { BellButton, BellEmpty, BellPanel, BellSection, bellItemCls } from './BellParts'

const POLL_MS = 120_000

/**
 * The planner nav bell. The layout doesn't re-render on client navigation, so the list is fetched here: on mount, on route change,
 * on tab focus, every two minutes, and when a page that changes bell content (mark reviewed/paid) asks for a refresh.
 */
export default function NotificationBell() {
  const t = useTranslations('Bell')
  const tp = useTranslations('Pay')
  const locale = useLocale() as Locale
  const pathname = usePathname()
  const [bell, setBell] = useState<BellData>(EMPTY_BELL)
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  const load = useCallback(() => {
    getBell().then(setBell, () => {})
  }, [])

  useEffect(() => {
    load()
  }, [load, pathname])

  useEffect(() => {
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    window.addEventListener(BELL_REFRESH_EVENT, onFocus)
    const timer = window.setInterval(load, POLL_MS)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener(BELL_REFRESH_EVENT, onFocus)
      window.clearInterval(timer)
    }
  }, [load])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = () => {
    const next = !open
    setOpen(next)
    if (next) {
      const unseen = bell.payments.filter((p) => !p.seenToday).map((p) => p.paymentId)
      if (unseen.length > 0) {
        // Optimistic: the badge drops now; the server write follows.
        setBell((b) => ({
          ...b,
          payments: b.payments.map((p) => ({ ...p, seenToday: true })),
          unseen: b.reviews.length + b.vendorDocs.length + b.vendorNotes.length + (b.coupleProofs?.length ?? 0) + (b.tasks?.length ?? 0),
        }))
        markPaymentsSeen(unseen).catch(() => {})
      }
    }
  }

  const total = bell.reviews.length + bell.payments.length + bell.vendorDocs.length + bell.vendorNotes.length + (bell.coupleProofs?.length ?? 0) + (bell.tasks?.length ?? 0)

  return (
    <div ref={rootRef} className="relative">
      <BellButton count={bell.unseen} label={bell.unseen > 0 ? t('ariaNew', { count: bell.unseen }) : t('aria')} expanded={open} onClick={toggle} />

      {open && (
        <BellPanel title={t('aria')} hint={total > 0 ? t('footer') : undefined}>
          {total === 0 ? (
            <BellEmpty>{t('empty')}</BellEmpty>
          ) : (
            <>
              {bell.reviews.length > 0 && (
                <BellSection title={t('rsvpsToReview')}>
                  {bell.reviews.map((r) => (
                    <li key={r.projectId}>
                      <Link href={`/planner/projects/${r.projectId}/guests`} onClick={() => setOpen(false)} className={bellItemCls}>
                        <span className="font-medium text-gray-900">{t('guestsToReview', { count: r.count })}</span>
                        <span className="block text-xs text-gray-500">{r.projectLabel}</span>
                      </Link>
                    </li>
                  ))}
                </BellSection>
              )}
              {(bell.vendorDocs.length > 0 || bell.vendorNotes.length > 0) && (
                <BellSection title={t('vendorGroup')}>
                  {bell.vendorDocs.map((d) => (
                    <li key={d.docId}>
                      <Link href={`/planner/projects/${d.projectId}/payments`} onClick={() => setOpen(false)} className={bellItemCls}>
                        <span className="block truncate font-medium text-gray-900">{t('vendorSent', { vendor: d.vendorName || '—', label: d.label })}</span>
                        <span className="block text-xs text-gray-500">
                          {tp(`docKind_${d.docKind}` as 'docKind_other')}{d.version > 1 ? ` · v${d.version}` : ''} · {d.projectLabel}
                        </span>
                      </Link>
                    </li>
                  ))}
                  {bell.vendorNotes.map((n) => (
                    <li key={n.threadId}>
                      <Link href={`/planner/projects/${n.projectId}/payments`} onClick={() => setOpen(false)} className={bellItemCls}>
                        <span className="block truncate font-medium text-gray-900">{t('vendorNotes', { count: n.count, vendor: n.vendorName || '—' })}</span>
                        <span className="block text-xs text-gray-500">{n.title} · {n.projectLabel}</span>
                      </Link>
                    </li>
                  ))}
                </BellSection>
              )}
              {(bell.tasks?.length ?? 0) > 0 && (
                <BellSection title={t('tasksGroup')}>
                  {bell.tasks!.map((x) => (
                    <li key={`${x.kind}:${x.taskId}`}>
                      <Link href={`/planner/projects/${x.projectId}/tasks?task=${x.taskId}`} onClick={() => setOpen(false)} className={bellItemCls}>
                        <span className="block truncate font-medium text-gray-900">{x.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] ${x.kind === 'overdue' || x.kind === 'needs_owner' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>{t(`task_${x.kind}`)}</span>
                          <span className="text-xs text-gray-500">{x.projectLabel}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </BellSection>
              )}
              {(bell.coupleProofs?.length ?? 0) > 0 && (
                <BellSection title={t('coupleGroup')}>
                  {bell.coupleProofs!.map((p) => (
                    <li key={p.paymentId}>
                      <Link href={`/planner/projects/${p.projectId}/payments`} onClick={() => setOpen(false)} className={bellItemCls}>
                        <span className="block truncate font-medium text-gray-900">{t('coupleProof', { vendor: p.vendorName, label: p.label })}</span>
                        <span className="block text-xs text-gray-500">{p.projectLabel}</span>
                      </Link>
                    </li>
                  ))}
                </BellSection>
              )}
              {bell.payments.length > 0 && (
                <BellSection title={t('payments')}>
                  {bell.payments.map((p) => (
                    <li key={p.paymentId}>
                      <Link href={`/planner/projects/${p.projectId}/payments`} onClick={() => setOpen(false)} className={bellItemCls}>
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="truncate font-medium text-gray-900">{p.vendorName} · {p.label}</span>
                          <span className="shrink-0 tabular-nums text-gray-900">{formatMoney(p.amount, bell.currency, locale)}</span>
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className={`rounded-full px-2 py-0.5 text-[11px] ${p.daysLeft < 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>{paymentWhen(p.daysLeft, t)}</span>
                          <span className="text-xs text-gray-500">{formatDate(p.dueDate, locale)}</span>
                        </span>
                        <span className="mt-0.5 block text-xs text-gray-400">{p.projectLabel}</span>
                      </Link>
                    </li>
                  ))}
                </BellSection>
              )}
            </>
          )}
        </BellPanel>
      )}
    </div>
  )
}
