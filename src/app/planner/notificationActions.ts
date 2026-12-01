'use server'

import { projectTitle } from '@/lib/projectTitle'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { getProjectAccess } from '@/lib/projectAccess'
import { madridToday } from '@/lib/rsvp'
import { addDays } from '@/lib/projectDates'
import { PAYMENT_LEAD_DAYS, buildBell, EMPTY_BELL, pendingVendorDocs, type BellData } from '@/lib/notifications'
import { formatDate } from '@/lib/projectDates'
import { getLocale, getTranslations } from 'next-intl/server'
import { taskNotices } from '@/lib/taskNotices'
import type { Locale } from '@/i18n/config'

/** Loads the bell for the signed-in planner. RLS (planner_can_access_project) decides what shows. Returns an empty bell instead of throwing, so a failed poll can't break the nav. */
export async function getBell(): Promise<BellData> {
  try {
    const supabase = await createClient()
    const ctx = await getPlannerContext(supabase)
    if (!ctx) return EMPTY_BELL

    const today = madridToday()
    const horizon = addDays(today, PAYMENT_LEAD_DAYS)

    const [payRes, reviewRes, docRes, openedRes, noteRes, seenRes, threadRes] = await Promise.all([
      supabase
        .from('project_payments')
        .select('id, project_id, vendor_name, label, amount, due_date, paid_at')
        .is('paid_at', null)
        .lte('due_date', horizon)
        .order('due_date')
        .limit(200),
      supabase.from('guests').select('project_id').eq('rsvp_needs_review', true).limit(1000),
      // Vendor exchange (migrations 061/062). A failure here only hides this group, never the rest of the bell.
      supabase
        .from('project_documents')
        .select('id, project_id, version_group_id, version, kind, label, status, vendor_name, uploaded_by')
        .eq('uploaded_by_vendor', true)
        .order('created_at', { ascending: false })
        .limit(300),
      supabase.from('document_opened').select('document_id').eq('user_id', ctx.userId).limit(2000),
      supabase
        .from('project_thread_notes')
        .select('thread_id, project_id, created_at')
        .eq('side', 'vendor')
        .order('created_at', { ascending: false })
        .limit(500),
      supabase.from('thread_seen').select('thread_id, seen_at').eq('user_id', ctx.userId).limit(2000),
      supabase.from('project_vendor_threads').select('id, project_id, title, rental_company_id').limit(1000),
    ])
    const taskList = await taskNotices(supabase, { userId: ctx.userId, plannerId: ctx.planner.id, role: ctx.planner.role, teamId: ctx.team.id }, today).catch(() => [])
    // Proofs of payment from the couple (migration 078), only on projects this person can edit.
    const { data: proofRows } = await supabase
      .from('project_payments')
      .select('id, project_id, vendor_name, label')
      .is('paid_at', null)
      .not('couple_proof_at', 'is', null)
      .limit(200)
    if (payRes.error || reviewRes.error) return { ...EMPTY_BELL, currency: ctx.team.currency }

    const payments = payRes.data ?? []
    // RSVP reviews are a to-do: only for projects this person can edit. Members who can merely view a Public
    // project can read its guests but cannot act on them, so they are not notified.
    const reviewProjects = [...new Set([...(reviewRes.data ?? []).map((g) => g.project_id as string), ...(proofRows ?? []).map((p) => p.project_id as string)])]
    const editable = new Set(
      (await Promise.all(reviewProjects.map(async (id) => ((await getProjectAccess(supabase, id)) === 'edit' ? id : null)))).filter(
        (id): id is string => id !== null,
      ),
    )
    const reviewGuests = (reviewRes.data ?? []).filter((g) => editable.has(g.project_id as string))
    const proofs = (proofRows ?? []).filter((p) => editable.has(p.project_id as string))
    const opened = new Set((openedRes.data ?? []).map((r) => r.document_id as string))
    const docsWaiting = docRes.error
      ? []
      : pendingVendorDocs((docRes.data ?? []).filter((d) => d.uploaded_by !== ctx.userId), opened)
    const seenAt = new Map((seenRes.data ?? []).map((r) => [r.thread_id as string, r.seen_at as string]))
    const threadById = new Map((threadRes.data ?? []).map((x) => [x.id as string, x]))
    const noteCounts = new Map<string, number>()
    if (!noteRes.error) {
      for (const n of noteRes.data ?? []) {
        const seen = seenAt.get(n.thread_id as string)
        if (!seen || (n.created_at as string) > seen) noteCounts.set(n.thread_id as string, (noteCounts.get(n.thread_id as string) ?? 0) + 1)
      }
    }
    const notesWaiting = [...noteCounts.entries()].filter(([id]) => threadById.has(id))
    const projectIds = [
      ...new Set([
        ...payments.map((p) => p.project_id),
        ...reviewGuests.map((g) => g.project_id),
        ...proofs.map((p) => p.project_id as string),
        ...taskList.map((x) => x.projectId),
        ...docsWaiting.map((d) => d.project_id as string),
        ...notesWaiting.map(([id]) => threadById.get(id)!.project_id as string),
      ]),
    ]

    const locale = (await getLocale()) as Locale
    const tc = await getTranslations('Common')
    const labels = new Map<string, string>()
    if (projectIds.length > 0) {
      const { data: projects } = await supabase
        .from('projects')
        .select('id, event_date, couple_names, venues(name)')
        .in('id', projectIds)
      for (const p of projects ?? []) {
        const title = projectTitle(p.couple_names, (p.venues as unknown as { name: string } | null)?.name ?? tc('project'))
        labels.set(p.id, p.event_date ? `${title} · ${formatDate(p.event_date, locale)}` : title)
      }
    }

    const seen: Record<string, string> = {}
    if (payments.length > 0) {
      const { data: seenRows } = await supabase
        .from('notification_payment_seen')
        .select('payment_id, seen_on')
        .eq('user_id', ctx.userId)
        .in('payment_id', payments.map((p) => p.id))
      for (const r of seenRows ?? []) seen[r.payment_id] = r.seen_on
    }

    const companyIds = [...new Set(notesWaiting.map(([id]) => threadById.get(id)!.rental_company_id as string))]
    const companyNames = new Map<string, string>()
    if (companyIds.length > 0) {
      const { data: companies } = await supabase.from('rental_companies').select('id, name').in('id', companyIds)
      for (const c of companies ?? []) companyNames.set(c.id as string, c.name as string)
    }
    const label = (id: string) => labels.get(id) ?? 'Project'
    const vendorDocs = docsWaiting.map((d) => ({
      docId: d.id as string,
      projectId: d.project_id as string,
      projectLabel: label(d.project_id as string),
      vendorName: (d.vendor_name as string | null) ?? '',
      label: d.label as string,
      docKind: d.kind as string,
      version: d.version as number,
    }))
    const vendorNotes = notesWaiting.map(([id, count]) => {
      const th = threadById.get(id)!
      return {
        threadId: id,
        projectId: th.project_id as string,
        projectLabel: label(th.project_id as string),
        vendorName: companyNames.get(th.rental_company_id as string) ?? '',
        title: th.title as string,
        count,
      }
    })

    const base = buildBell({
      today,
      currency: ctx.team.currency,
      payments,
      reviewGuests,
      seen,
      projectLabel: label,
    })
    const coupleProofs = proofs.map((p) => ({
      paymentId: p.id as string,
      projectId: p.project_id as string,
      projectLabel: label(p.project_id as string),
      vendorName: p.vendor_name as string,
      label: p.label as string,
    }))
    const tasks = taskList.map((x) => ({ ...x, projectLabel: label(x.projectId) }))
    return {
      ...base,
      vendorDocs,
      vendorNotes,
      coupleProofs,
      tasks,
      unseen: base.unseen + vendorDocs.length + vendorNotes.length + coupleProofs.length + tasks.length,
    }
  } catch {
    return EMPTY_BELL
  }
}

/** The user opened the bell: today's payment reminders count as seen until tomorrow. */
export async function markPaymentsSeen(paymentIds: string[]): Promise<void> {
  try {
    const ids = [...new Set(paymentIds)].filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 200)
    if (ids.length === 0) return
    const supabase = await createClient()
    const ctx = await getPlannerContext(supabase)
    if (!ctx) return
    const today = madridToday()
    await supabase
      .from('notification_payment_seen')
      .upsert(ids.map((payment_id) => ({ user_id: ctx.userId, payment_id, seen_on: today })), { onConflict: 'user_id,payment_id' })
  } catch {
    // Best effort: the worst case is the badge shows again on the next load.
  }
}

/** The planner opened or downloaded a vendor's document (migration 062): it leaves the bell. */
export async function markDocumentOpened(docId: string): Promise<void> {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(docId)) return
    const supabase = await createClient()
    await supabase.rpc('mark_document_opened', { p_doc: docId })
  } catch {
    // Best effort: the document simply stays in the bell.
  }
}

/** The planner opened a thread's notes (migration 062): its new vendor notes leave the bell. */
export async function markThreadSeen(threadId: string): Promise<void> {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(threadId)) return
    const supabase = await createClient()
    await supabase.rpc('mark_thread_seen', { p_thread: threadId })
  } catch {
    // Best effort.
  }
}
