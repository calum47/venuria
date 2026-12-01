import { getLocale, getTranslations } from 'next-intl/server'
import { INTL_TAG, type Locale } from '@/i18n/config'
import { formatMoney } from '@/lib/payments'
import { formatDateNoWeekday } from '@/lib/projectDates'
import { madridToday } from '@/lib/rsvp'
import { requireCouple, loadCoupleProject } from '../data'
import PageHeader from '../PageHeader'
import CoupleDocuments, { type CoupleDoc, type CouplePayment } from './CoupleDocuments'

/** Only the payments and documents the planner ticked "Visible to couple"; of a document with versions, the latest shared one. */
export default async function CoupleDocumentsPage() {
  const { ctx, admin } = await requireCouple()
  const t = await getTranslations('CoupleArea')
  const locale = (await getLocale()) as Locale
  const project = await loadCoupleProject(admin, ctx.projectId)
  if (!project) return <p className="text-sm text-gray-500">{t('noProject')}</p>
  const [paysRes, docsRes, vendorsRes] = await Promise.all([
    admin.from('project_payments').select('id, vendor_name, vendor_id, label, amount, due_date, paid_at, couple_proof_at').eq('project_id', ctx.projectId).eq('visible_to_couple', true).order('due_date'),
    admin.from('project_documents').select('id, payment_id, vendor_name, kind, label, created_at, version_group_id, version, uploaded_by_couple').eq('project_id', ctx.projectId).eq('visible_to_couple', true).order('version', { ascending: false }),
    admin.from('team_vendors').select('id, name').eq('team_id', project.teamId),
  ])
  const vendorName = new Map(((vendorsRes.data ?? []) as { id: string; name: string }[]).map((v) => [v.id, v.name]))
  const money = (n: number) => formatMoney(n, project.currency, locale)

  // Latest shared version of each document.
  const seen = new Set<string>()
  const docs: CoupleDoc[] = []
  for (const d of (docsRes.data ?? []) as { id: string; payment_id: string | null; vendor_name: string | null; kind: string; label: string; created_at: string; version_group_id: string; version: number; uploaded_by_couple: boolean }[]) {
    if (seen.has(d.version_group_id)) continue
    seen.add(d.version_group_id)
    docs.push({ id: d.id, paymentId: d.payment_id, label: d.label, vendor: d.vendor_name, date: formatDateNoWeekday(d.created_at.slice(0, 10), locale), mine: d.uploaded_by_couple })
  }
  const payments: CouplePayment[] = ((paysRes.data ?? []) as { id: string; vendor_name: string; vendor_id: string | null; label: string; amount: number; due_date: string; paid_at: string | null; couple_proof_at: string | null }[]).map((p) => ({
    id: p.id,
    vendor: (p.vendor_id ? vendorName.get(p.vendor_id) : undefined) ?? p.vendor_name,
    label: p.label,
    amount: money(Number(p.amount)),
    due: formatDateNoWeekday(p.due_date, locale),
    dueIso: p.due_date,
    dueDay: new Date(`${p.due_date}T00:00:00Z`).toLocaleDateString(INTL_TAG[locale], { day: 'numeric', timeZone: 'UTC' }),
    dueMonth: new Date(`${p.due_date}T00:00:00Z`).toLocaleDateString(INTL_TAG[locale], { month: 'short', timeZone: 'UTC' }).replace('.', ''),
    paid: !!p.paid_at,
    proofSent: !!p.couple_proof_at,
  }))

  const rawPays = (paysRes.data ?? []) as { amount: number; paid_at: string | null }[]
  const summary = {
    paid: money(rawPays.filter((p) => p.paid_at).reduce((a, p) => a + Number(p.amount), 0)),
    toPay: money(rawPays.filter((p) => !p.paid_at).reduce((a, p) => a + Number(p.amount), 0)),
  }

  return (
    <div className="space-y-5">
      <PageHeader title={t('documentsTitle')} hint={t('documentsHint')} />
      <CoupleDocuments payments={payments} docs={docs} summary={summary} today={madridToday()} />
    </div>
  )
}
