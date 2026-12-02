'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import { getBell, markPaymentsSeen } from '@/app/planner/notificationActions'
import { BELL_REFRESH_EVENT, EMPTY_BELL, paymentWhen, type BellData } from '@/lib/notifications'
import { formatMoney } from '@/lib/payments'
import { formatDate } from '@/lib/projectDates'
import { BellButton, BellEmpty, BellItem, BellPanel, BellPill, BellSection } from './BellParts'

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

  const close = () => setOpen(false)
  const total = bell.reviews.length + bell.payments.length + bell.vendorDocs.length + bell.vendorNotes.length + (bell.coupleProofs?.length ?? 0) + (bell.tasks?.length ?? 0)

  return (
    <div ref={rootRef} className="relative">
      <BellButton count={bell.unseen} label={bell.unseen > 0 ? t('ariaNew', { count: bell.unseen }) : t('aria')} expanded={open} onClick={toggle} />

      {open && (
        <BellPanel title={t('aria')} count={total} hint={total > 0 ? t('footer') : undefined} infoLabel={t('howItWorks')}>
          {total === 0 ? (
            <BellEmpty>{t('empty')}</BellEmpty>
          ) : (
            <>
              {bell.reviews.length > 0 && (
                <BellSection title={t('rsvpsToReview')} count={bell.reviews.length}>
                  {bell.reviews.map((r) => (
                    <BellItem key={r.projectId} href={`/planner/projects/${r.projectId}/guests`} onNavigate={close} icon="guests" title={t('guestsToReview', { count: r.count })} project={r.projectLabel} />
                  ))}
                </BellSection>
              )}
              {bell.payments.length > 0 && (
                <BellSection title={t('payments')} count={bell.payments.length}>
                  {bell.payments.map((p) => (
                    <BellItem
                      key={p.paymentId}
                      href={`/planner/projects/${p.projectId}/payments`}
                      onNavigate={close}
                      icon="payment"
                      tone={p.daysLeft < 0 ? 'red' : 'amber'}
                      title={`${p.vendorName} · ${p.label}`}
                      right={formatMoney(p.amount, bell.currency, locale)}
                      project={p.projectLabel}
                    >
                      <BellPill tone={p.daysLeft < 0 ? 'red' : 'amber'}>{paymentWhen(p.daysLeft, t)}</BellPill>
                      <span>{formatDate(p.dueDate, locale)}</span>
                    </BellItem>
                  ))}
                </BellSection>
              )}
              {(bell.tasks?.length ?? 0) > 0 && (
                <BellSection title={t('tasksGroup')} count={bell.tasks!.length}>
                  {bell.tasks!.map((x) => {
                    const tone = x.kind === 'overdue' || x.kind === 'needs_owner' ? 'red' : x.kind === 'today' ? 'amber' : 'brand'
                    return (
                      <BellItem key={`${x.kind}:${x.taskId}`} href={`/planner/projects/${x.projectId}/tasks?task=${x.taskId}`} onNavigate={close} icon="task" tone={tone} title={x.title} project={x.projectLabel}>
                        <BellPill tone={tone}>{t(`task_${x.kind}`)}</BellPill>
                      </BellItem>
                    )
                  })}
                </BellSection>
              )}
              {(bell.vendorDocs.length > 0 || bell.vendorNotes.length > 0) && (
                <BellSection title={t('vendorGroup')} count={bell.vendorDocs.length + bell.vendorNotes.length}>
                  {bell.vendorDocs.map((d) => (
                    <BellItem key={d.docId} href={`/planner/projects/${d.projectId}/payments?tab=documents`} onNavigate={close} icon="file" title={t('vendorSent', { vendor: d.vendorName || '—', label: d.label })} project={d.projectLabel}>
                      <span>{tp(`docKind_${d.docKind}` as 'docKind_other')}{d.version > 1 ? ` · v${d.version}` : ''}</span>
                    </BellItem>
                  ))}
                  {bell.vendorNotes.map((n) => (
                    <BellItem key={n.threadId} href={`/planner/projects/${n.projectId}/payments?tab=documents`} onNavigate={close} icon="note" title={t('vendorNotes', { count: n.count, vendor: n.vendorName || '—' })} project={n.projectLabel}>
                      <span className="truncate">{n.title}</span>
                    </BellItem>
                  ))}
                </BellSection>
              )}
              {(bell.coupleProofs?.length ?? 0) > 0 && (
                <BellSection title={t('coupleGroup')} count={bell.coupleProofs!.length}>
                  {bell.coupleProofs!.map((p) => (
                    <BellItem key={p.paymentId} href={`/planner/projects/${p.projectId}/payments`} onNavigate={close} icon="proof" title={t('coupleProof', { vendor: p.vendorName, label: p.label })} project={p.projectLabel} />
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
