import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import type { PlannerContext } from '@/lib/supabase/plannerContext'
import { projectTitle } from '@/lib/projectTitle'
import { formatDate, todayIso } from '@/lib/projectDates'
import type { Locale } from '@/i18n/config'
import type { DbTeamVendor } from '@/types/db'
import VendorContact from './[vendorId]/VendorContact'
import VendorLinks from './[vendorId]/VendorLinks'
import type { LinkItem } from '@/lib/projectLinks'
import VendorDocs, { type LibraryDocView } from './[vendorId]/VendorDocs'
import VendorWeddings, { type VendorWedding } from './[vendorId]/VendorWeddings'

/**
 * One vendor's details: contact (editable), standard documents (Managers and Leads only, as RLS on
 * team_vendor_documents says) and the weddings it is on. Used by the vendor's own page and by the
 * right-hand pane of the Vendors page. Returns null when the vendor isn't in the planner's team.
 */
export default async function VendorDetail({
  vendorId,
  ctx,
  startEditing,
  pane = false,
}: {
  vendorId: string
  ctx: PlannerContext
  startEditing: boolean
  /** Shown beside the vendor list: no back link, smaller header, link to the full page. */
  pane?: boolean
}) {
  const t = await getTranslations('VendorLibrary')
  const tl = await getTranslations('Links')
  const locale = (await getLocale()) as Locale
  const supabase = await createClient()
  const canManage = ctx.planner.role !== 'member'

  const { data: vendorRow } = await supabase.from('team_vendors').select('*').eq('id', vendorId).eq('team_id', ctx.team.id).maybeSingle()
  if (!vendorRow) return null
  const vendor = vendorRow as DbTeamVendor

  const [{ data: categoryRows }, { data: docRows }, { data: links }, { data: manualRows }, { data: projectRows }, { data: myAssignments }, { data: linkRows }] = await Promise.all([
    supabase.from('team_categories').select('id, name').eq('team_id', ctx.team.id).order('sort_order').order('name'),
    canManage
      ? supabase.from('team_vendor_documents').select('id, label, kind, size_bytes, auto_add, created_at').eq('vendor_id', vendorId).order('created_at')
      : Promise.resolve({ data: [] }),
    supabase.rpc('team_vendor_links'),
    // Hand-made links (migration 094). If the table isn't there yet, this simply returns nothing.
    supabase.from('project_team_vendors').select('project_id').eq('vendor_id', vendorId),
    supabase.from('projects').select('id, event_date, couple_names, visibility, venues(name)').eq('team_id', ctx.team.id),
    supabase.from('project_assignees').select('project_id').eq('planner_id', ctx.planner.id),
    // Links (migration 104). The password stays on the server: only whether there is one.
    supabase.from('vendor_links').select('id, label, url, shared_with_couple, password').eq('vendor_id', vendorId).order('position').order('created_at'),
  ])
  const vendorLinks: LinkItem[] = ((linkRows ?? []) as { id: string; label: string; url: string; shared_with_couple: boolean; password: string | null }[])
    .map((r) => ({ id: r.id, label: r.label, url: r.url, shared: r.shared_with_couple, hasPassword: r.password !== null }))
  const categories = (categoryRows ?? []) as { id: string; name: string }[]
  const category = categories.find((c) => c.id === vendor.category_id)
  const projects = (projectRows ?? []).map((p) => ({
    id: p.id as string,
    date: (p.event_date as string | null) ?? null,
    visibility: p.visibility as string,
    title: projectTitle(p.couple_names as string | null, (p.venues as unknown as { name: string } | null)?.name ?? ''),
  }))
  const projectById = new Map(projects.map((p) => [p.id, p]))
  const linkedIds = [...new Set(((links ?? []) as { vendor_id: string; project_id: string }[]).filter((l) => l.vendor_id === vendorId).map((l) => l.project_id))].filter((id) => projectById.has(id))
  const manual = new Set((manualRows ?? []).map((r) => r.project_id as string))

  const { data: existing } = linkedIds.length
    ? await supabase.from('project_documents').select('project_id, label').in('project_id', linkedIds).ilike('vendor_name', vendor.name.replace(/[%_\\]/g, '\\$&'))
    : { data: [] }
  const have = new Map<string, Set<string>>()
  for (const d of existing ?? []) have.set(d.project_id as string, (have.get(d.project_id as string) ?? new Set<string>()).add((d.label as string).trim().toLowerCase()))

  const docs: LibraryDocView[] = (docRows ?? []).map((d) => ({ id: d.id as string, label: d.label as string, kind: d.kind as string, sizeBytes: Number(d.size_bytes), autoAdd: !!d.auto_add }))
  const today = todayIso()
  const weddings: VendorWedding[] = linkedIds
    .map((id) => projectById.get(id)!)
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
    .map((p) => ({
      id: p.id,
      title: p.title,
      dateLabel: p.date ? formatDate(p.date, locale) : null,
      upcoming: !p.date || p.date >= today,
      manual: manual.has(p.id),
      has: docs.filter((d) => have.get(p.id)?.has(d.label.trim().toLowerCase())).map((d) => d.id),
    }))

  // Weddings to offer: upcoming or undated ones the planner can edit (same rule as planner_can_access_project; the database checks again).
  const mine = new Set((myAssignments ?? []).map((a) => a.project_id as string))
  const canEdit = (p: (typeof projects)[number]) => ctx.planner.role === 'manager' || mine.has(p.id) || (ctx.planner.role === 'lead' && p.visibility === 'public')
  const linked = new Set(linkedIds)
  const options = projects
    .filter((p) => !linked.has(p.id) && canEdit(p) && (!p.date || p.date >= today))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
    .map((p) => ({ id: p.id, title: p.date ? `${p.title} · ${formatDate(p.date, locale)}` : p.title }))

  const selfHref = pane ? `/planner/vendors?v=${vendor.id}` : `/planner/vendors/${vendor.id}`

  return (
    <div className="space-y-5">
      <div>
        {!pane && <Link href="/planner/vendors" className="text-xs text-gray-500 hover:text-gray-900">← {t('title')}</Link>}
        <div className={`flex items-center gap-4 ${pane ? '' : 'mt-2'}`}>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full font-serif text-2xl font-semibold text-white" style={{ background: vendor.colour }} aria-hidden>
            {vendor.name.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-serif text-3xl font-semibold text-gray-900">{vendor.name}</h1>
            <p className="text-sm text-gray-500">{category?.name ?? t('uncategorised')} · {t('weddings', { count: weddings.length })}</p>
          </div>
          {pane && (
            <Link href={`/planner/vendors/${vendor.id}`} className="shrink-0 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-600 hover:border-gray-300 hover:text-gray-900">
              {t('openFullPage')} ↗
            </Link>
          )}
        </div>
      </div>
      <div className={`grid gap-5 ${pane ? '2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'} lg:items-start`}>
        <div className="space-y-5">
          <VendorContact vendor={vendor} categories={categories} startEditing={startEditing} selfHref={selfHref} />
          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-serif text-xl font-semibold text-gray-900">{tl('title')}</h2>
            <VendorLinks key={vendor.id} vendorId={vendor.id} initial={vendorLinks} />
          </section>
          {canManage ? (
            <VendorDocs vendorId={vendor.id} docs={docs} />
          ) : (
            <p className="px-1 text-xs text-gray-400">{t('docsLeadsOnly')}</p>
          )}
        </div>
        <VendorWeddings vendorId={vendor.id} weddings={weddings} options={options} docs={canManage ? docs : null} />
      </div>
    </div>
  )
}
