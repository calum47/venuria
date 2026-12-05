import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import InfoTip from '@/components/ui/InfoTip'
import type { Locale } from '@/i18n/config'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { formatDate, todayIso } from '@/lib/projectDates'
import NewVendorForm from './NewVendorForm'
import VendorDetail from './VendorDetail'
import VendorDirectory, { type DirectoryVendor } from './VendorDirectory'
import type { DbTeamCategory, DbTeamVendor } from '@/types/db'

/**
 * The team's vendors as list + detail: a slim, searchable list on the left and the selected vendor (?v=, else the
 * first) on the right, so planners can click down the list without leaving the page. Phones get the list only; a row
 * opens the vendor's own page. Everyone in the team can use it; documents stay with Managers and Leads.
 */
export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ v?: string; new?: string }> }) {
  const { v: wanted, new: isNew } = await searchParams
  const t = await getTranslations('VendorLibrary')
  const tip = await getTranslations('Tips')
  const locale = (await getLocale()) as Locale
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) redirect('/planner')

  const [{ data: vendorRows }, { data: categoryRows }, { data: links }, { data: projectRows }] = await Promise.all([
    supabase.from('team_vendors').select('*').eq('team_id', ctx.team.id).order('name'),
    supabase.from('team_categories').select('*').eq('team_id', ctx.team.id).order('sort_order').order('name'),
    supabase.rpc('team_vendor_links'),
    supabase.from('projects').select('id, event_date').eq('team_id', ctx.team.id),
  ])
  const vendors = (vendorRows ?? []) as DbTeamVendor[]
  const categories = (categoryRows ?? []) as DbTeamCategory[]
  const dateOf = new Map((projectRows ?? []).map((p) => [p.id as string, (p.event_date as string | null) ?? null]))
  const today = todayIso()

  const byVendor = new Map<string, string[]>()
  for (const l of (links ?? []) as { vendor_id: string; project_id: string }[]) {
    if (!dateOf.has(l.project_id)) continue
    byVendor.set(l.vendor_id, [...(byVendor.get(l.vendor_id) ?? []), l.project_id])
  }
  const catName = new Map(categories.map((c) => [c.id, c.name]))

  const list: DirectoryVendor[] = vendors.map((v) => {
    const projects = byVendor.get(v.id) ?? []
    const next = projects.map((id) => dateOf.get(id)).filter((d): d is string => !!d && d >= today).sort()[0]
    return {
      id: v.id,
      name: v.name,
      colour: v.colour,
      categoryId: v.category_id && catName.has(v.category_id) ? v.category_id : null,
      categoryName: v.category_id ? catName.get(v.category_id) ?? null : null,
      contactName: v.contact_name,
      phone: v.phone,
      email: v.email,
      instagram: v.instagram,
      weddings: projects.length,
      next: next ? formatDate(next, locale) : null,
    }
  })

  const selectedId = list.find((v) => v.id === wanted)?.id ?? list[0]?.id ?? null
  const detail = selectedId ? await VendorDetail({ vendorId: selectedId, ctx, startEditing: isNew === '1' && selectedId === wanted, pane: true }) : null

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5 lg:max-w-[90rem] 3xl:max-w-[110rem]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{ctx.team.name}</p>
            <h1 className="flex items-center gap-2 font-serif text-3xl font-semibold text-gray-900">
              <span>{t('title')} <span className="font-sans text-base font-normal text-gray-400">{vendors.length}</span></span>
              <InfoTip text={tip('vendorsLibrary')} />
            </h1>
          </div>
          <NewVendorForm teamId={ctx.team.id} categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
        </div>
        {vendors.length === 0 ? (
          <p className="rounded-2xl border border-gray-200 bg-white px-5 py-6 text-sm text-gray-500 shadow-sm">{t('empty')}</p>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start xl:grid-cols-[22rem_minmax(0,1fr)]">
            <div className="lg:sticky lg:top-4">
              <VendorDirectory vendors={list} categories={categories.map((c) => ({ id: c.id, name: c.name }))} selectedId={selectedId} />
            </div>
            {detail && (
              <section key={selectedId} className="hidden min-w-0 lg:block">
                {detail}
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
