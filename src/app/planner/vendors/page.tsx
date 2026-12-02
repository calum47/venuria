import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import InfoTip from '@/components/ui/InfoTip'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import NewVendorForm from './NewVendorForm'
import type { DbTeamCategory, DbTeamVendor } from '@/types/db'

/** Vendor library: every vendor of the team, by category, with how many weddings they have worked on in Venuria. Managers and Leads only. */
export default async function VendorsPage() {
  const t = await getTranslations('VendorLibrary')
  const tip = await getTranslations('Tips')
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx || ctx.planner.role === 'member') redirect('/planner')

  const [{ data: vendorRows }, { data: categoryRows }, { data: links }] = await Promise.all([
    supabase.from('team_vendors').select('*').eq('team_id', ctx.team.id).order('name'),
    supabase.from('team_categories').select('*').eq('team_id', ctx.team.id).order('sort_order').order('name'),
    supabase.rpc('team_vendor_links'),
  ])
  const vendors = (vendorRows ?? []) as DbTeamVendor[]
  const categories = (categoryRows ?? []) as DbTeamCategory[]
  const counts = new Map<string, number>()
  for (const l of (links ?? []) as { vendor_id: string }[]) counts.set(l.vendor_id, (counts.get(l.vendor_id) ?? 0) + 1)

  const groups = [
    ...categories.map((c) => ({ id: c.id, name: c.name, items: vendors.filter((v) => v.category_id === c.id) })),
    { id: 'none', name: t('uncategorised'), items: vendors.filter((v) => !v.category_id || !categories.some((c) => c.id === v.category_id)) },
  ].filter((g) => g.items.length > 0)

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-5xl 3xl:max-w-[88rem] space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{ctx.team.name}</p>
            <h1 className="mt-1 flex items-center gap-3 text-4xl font-semibold tracking-tight text-gray-900">{t('title')}<InfoTip text={tip('vendorsLibrary')} /></h1>
          </div>
          <NewVendorForm teamId={ctx.team.id} categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
        </div>
        {groups.length === 0 && <p className="text-sm text-gray-500">{t('empty')}</p>}
        <div className="grid gap-5 lg:grid-cols-2">
          {groups.map((g) => (
            <section key={g.id} className="rounded-2xl border border-gray-200 bg-white p-4">
              <h2 className="font-serif text-xl text-gray-900">{g.name}</h2>
              <ul className="mt-2 divide-y divide-gray-100">
                {g.items.map((v) => (
                  <li key={v.id}>
                    <Link href={`/planner/vendors/${v.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:text-brand-600">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: v.colour }} />
                      <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{v.name}</span>
                      <span className="shrink-0 text-xs text-gray-500">{t('weddings', { count: counts.get(v.id) ?? 0 })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}
