import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { projectTitle } from '@/lib/projectTitle'
import { formatDate } from '@/lib/projectDates'
import type { Locale } from '@/i18n/config'
import type { DbTeamVendor } from '@/types/db'
import VendorDocs, { type LibraryDocView, type LibraryProject } from './VendorDocs'

/** One vendor: contact details, saved standard documents and the planner's projects it is on. Managers and Leads only. */
export default async function VendorPage({ params }: { params: Promise<{ vendorId: string }> }) {
  const { vendorId } = await params
  const t = await getTranslations('VendorLibrary')
  const locale = (await getLocale()) as Locale
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) redirect('/planner')
  // Members look vendors up (contact, weddings); the document library stays with Leads and Managers (RLS on team_vendor_documents).
  const canManage = ctx.planner.role !== 'member'

  const { data: vendorRow } = await supabase.from('team_vendors').select('*').eq('id', vendorId).eq('team_id', ctx.team.id).maybeSingle()
  if (!vendorRow) notFound()
  const vendor = vendorRow as DbTeamVendor

  const [{ data: category }, { data: docRows }, { data: links }] = await Promise.all([
    vendor.category_id ? supabase.from('team_categories').select('name').eq('id', vendor.category_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase
      .from('team_vendor_documents')
      .select('id, label, kind, size_bytes, auto_add, created_at')
      .eq('vendor_id', vendorId)
      .order('created_at'),
    supabase.rpc('team_vendor_links'),
  ])
  const projectIds = ((links ?? []) as { vendor_id: string; project_id: string }[]).filter((l) => l.vendor_id === vendorId).map((l) => l.project_id)
  const [{ data: projectRows }, { data: existing }] = projectIds.length
    ? await Promise.all([
        supabase.from('projects').select('id, event_date, couple_names, venues(name)').in('id', projectIds),
        supabase.from('project_documents').select('project_id, label').in('project_id', projectIds).ilike('vendor_name', vendor.name.replace(/[%_\\]/g, '\\$&')),
      ])
    : [{ data: [] }, { data: [] }]

  const have = new Map<string, Set<string>>()
  for (const d of existing ?? []) {
    const s = have.get(d.project_id as string) ?? new Set<string>()
    s.add((d.label as string).trim().toLowerCase())
    have.set(d.project_id as string, s)
  }
  const docs: LibraryDocView[] = (docRows ?? []).map((d) => ({
    id: d.id as string,
    label: d.label as string,
    kind: d.kind as string,
    sizeBytes: Number(d.size_bytes),
    autoAdd: !!d.auto_add,
  }))
  const today = new Date().toISOString().slice(0, 10)
  const projects: LibraryProject[] = (projectRows ?? [])
    .map((p) => ({
      id: p.id as string,
      title: projectTitle(p.couple_names as string | null, (p.venues as unknown as { name: string } | null)?.name ?? ''),
      date: (p.event_date as string | null) ?? null,
      dateLabel: p.event_date ? formatDate(p.event_date as string, locale) : null,
      has: docs.filter((d) => have.get(p.id as string)?.has(d.label.trim().toLowerCase())).map((d) => d.id),
    }))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'))
    .map((p) => ({ ...p, upcoming: !p.date || p.date >= today }))

  const contact: [string, string | null][] = [
    [t('contactName'), vendor.contact_name],
    [t('phone'), vendor.phone],
    [t('email'), vendor.email],
    [t('instagram'), vendor.instagram],
    [t('notes'), vendor.notes],
  ]

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-5xl 3xl:max-w-[88rem] space-y-6">
        <div>
          <Link href="/planner/vendors" className="text-sm text-gray-500 hover:text-gray-900">← {t('title')}</Link>
          <p className="mt-2 text-xs font-medium uppercase tracking-wide text-gray-400">{category?.name ?? t('uncategorised')}</p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight text-gray-900">{vendor.name}</h1>
          <p className="mt-1 text-sm text-gray-500">{t('weddings', { count: projects.length })}</p>
        </div>
        <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
          <section className="rounded-2xl border border-gray-200 bg-white p-4">
            <h2 className="font-serif text-xl text-gray-900">{t('contact')}</h2>
            <dl className="mt-2 space-y-2 text-sm">
              {contact.filter(([, v]) => v).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-gray-400">{k}</dt>
                  <dd className="whitespace-pre-line break-words text-gray-800">{v}</dd>
                </div>
              ))}
              {contact.every(([, v]) => !v) && <p className="text-gray-400">—</p>}
            </dl>
          </section>
          {canManage ? (
            <VendorDocs docs={docs} projects={projects} />
          ) : (
            <section className="rounded-2xl border border-gray-200 bg-white p-4">
              <h2 className="font-serif text-xl text-gray-900">{t('projects')}</h2>
              <ul className="mt-2 divide-y divide-gray-100 text-sm">
                {projects.map((p) => (
                  <li key={p.id} className="py-2">
                    <Link href={`/planner/projects/${p.id}`} className="font-medium text-gray-900 hover:text-brand-600 hover:underline">{p.title}</Link>
                  </li>
                ))}
                {projects.length === 0 && <li className="py-2 text-gray-400">{t('noProjects')}</li>}
              </ul>
            </section>
          )}
        </div>
      </div>
    </main>
  )
}
