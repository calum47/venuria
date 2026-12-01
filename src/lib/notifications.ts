/**
 * Bell notifications. Pure. Nothing is stored: the list is derived on each load from data the planner can see:
 * RSVP guests waiting for review, and unpaid payments due within PAYMENT_LEAD_DAYS or overdue.
 */
import { daysUntil } from '@/lib/projectDates'
import type { Tr } from '@/i18n/types'

/** A payment starts appearing this many days before its due date (due date included). */
export const PAYMENT_LEAD_DAYS = 7

export type ReviewNotification = {
  kind: 'rsvp_review'
  projectId: string
  projectLabel: string
  count: number
}

export type PaymentNotification = {
  kind: 'payment'
  paymentId: string
  projectId: string
  projectLabel: string
  vendorName: string
  label: string
  amount: number
  dueDate: string
  /** Negative = overdue by that many days; 0 = due today. */
  daysLeft: number
  /** The user has already opened the bell today while this payment was listed. */
  seenToday: boolean
}

/** A document a vendor uploaded that this planner has neither opened nor answered yet (migration 062). */
export type VendorDocNotification = {
  docId: string
  projectId: string
  projectLabel: string
  vendorName: string
  label: string
  docKind: string
  version: number
}

/** Notes a vendor wrote in a thread since this planner last opened it. */
export type VendorNoteNotification = {
  threadId: string
  projectId: string
  projectLabel: string
  vendorName: string
  title: string
  count: number
}

export type BellData = {
  currency: string
  reviews: ReviewNotification[]
  payments: PaymentNotification[]
  vendorDocs: VendorDocNotification[]
  vendorNotes: VendorNoteNotification[]
  /** Migration 078: the couple uploaded proof of payment on an unpaid payment; stays until the planner marks it paid. */
  coupleProofs?: { paymentId: string; projectId: string; projectLabel: string; vendorName: string; label: string }[]
  /** Migration 079: tasks assigned to me / updated by someone else since I opened them / due, and (Managers, Leads) tasks with no owner in the team. */
  tasks?: (import('./taskNotices').TaskNotice & { projectLabel: string })[]
  /** Badge number: reviews still open + payment reminders not yet seen today + vendor documents and replies. */
  unseen: number
}

export const EMPTY_BELL: BellData = { currency: 'EUR', reviews: [], payments: [], vendorDocs: [], vendorNotes: [], unseen: 0 }

type DocRow = { id: string; version_group_id: string; version: number; kind: string; status: string | null }

/** Vendor documents that still need this planner: the latest version, not yet opened, and (proposals, contract drafts) not yet answered. */
export function pendingVendorDocs<T extends DocRow>(rows: T[], opened: ReadonlySet<string>): T[] {
  const latest = new Map<string, number>()
  for (const r of rows) latest.set(r.version_group_id, Math.max(latest.get(r.version_group_id) ?? 0, r.version))
  return rows.filter((r) => {
    if (r.version !== latest.get(r.version_group_id) || opened.has(r.id)) return false
    const answerable = r.kind === 'quote' || r.kind === 'contract_draft'
    return answerable ? r.status === 'pending' : true
  })
}

type PaymentRow = {
  id: string
  project_id: string
  vendor_name: string
  label: string
  amount: number | string
  due_date: string
  paid_at: string | null
}

/** Unpaid and due within the lead window (or overdue). `today` is a YYYY-MM-DD calendar day. */
export function paymentNeedsReminder(p: Pick<PaymentRow, 'due_date' | 'paid_at'>, today: string): boolean {
  return !p.paid_at && daysUntil(p.due_date, today) <= PAYMENT_LEAD_DAYS
}

export function buildBell(input: {
  today: string
  currency: string
  payments: PaymentRow[]
  /** guest rows that still need review: one entry per guest */
  reviewGuests: { project_id: string }[]
  /** payment id -> last day the user opened the bell while it was listed */
  seen: Record<string, string>
  projectLabel: (projectId: string) => string
}): BellData {
  const { today, currency, seen, projectLabel } = input

  const counts = new Map<string, number>()
  for (const g of input.reviewGuests) counts.set(g.project_id, (counts.get(g.project_id) ?? 0) + 1)
  const reviews: ReviewNotification[] = [...counts.entries()]
    .map(([projectId, count]) => ({ kind: 'rsvp_review' as const, projectId, projectLabel: projectLabel(projectId), count }))
    .sort((a, b) => a.projectLabel.localeCompare(b.projectLabel))

  const payments: PaymentNotification[] = input.payments
    .filter((p) => paymentNeedsReminder(p, today))
    .map((p) => ({
      kind: 'payment' as const,
      paymentId: p.id,
      projectId: p.project_id,
      projectLabel: projectLabel(p.project_id),
      vendorName: p.vendor_name,
      label: p.label,
      amount: Number(p.amount),
      dueDate: p.due_date,
      daysLeft: daysUntil(p.due_date, today),
      seenToday: seen[p.id] === today,
    }))
    // Most urgent first: most overdue, then soonest.
    .sort((a, b) => a.daysLeft - b.daysLeft || a.vendorName.localeCompare(b.vendorName))

  const unseen = reviews.length + payments.filter((p) => !p.seenToday).length
  return { currency, reviews, payments, vendorDocs: [], vendorNotes: [], unseen }
}

/** `t` = translator for "Bell". */
export function paymentWhen(daysLeft: number, t: Tr): string {
  if (daysLeft < 0) return t('overdueDays', { count: -daysLeft })
  if (daysLeft === 0) return t('dueToday')
  if (daysLeft === 1) return t('dueTomorrow')
  return t('dueInDays', { count: daysLeft })
}

/** Pages call this after they change something the bell shows (mark reviewed, mark paid). */
export const BELL_REFRESH_EVENT = 'venuria:bell-refresh'
export function requestBellRefresh(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(BELL_REFRESH_EVENT))
}
