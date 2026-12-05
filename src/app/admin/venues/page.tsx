import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { AdminTitle } from '../DirectoryList'

/** Venues with no venue manager yet: the admin prepares their areas until a manager is linked. */
export default async function AdminUnassignedVenuesPage() {
  const t = await getTranslations('Admin')
  const supabase = await createClient()
  const [{ data: venues }, { data: managers }, { data: rooms }] = await Promise.all([
    supabase.from('venues').select('id, name, created_at').order('name'),
    supabase.from('venue_managers').select('venue_id'),
    supabase.from('rooms').select('id, venue_id, floor_plan_image_url'),
  ])
  const linked = new Set((managers ?? []).map((m) => m.venue_id as string))
  const list = (venues ?? []).filter((v) => !linked.has(v.id))

  return (
    <div className="mx-auto max-w-6xl space-y-5 3xl:max-w-[88rem]">
      <AdminTitle>{t('unassignedTitle')}</AdminTitle>
      {list.length === 0 ? (
        <p className="rounded-2xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-500 shadow-sm">{t('unassignedEmpty')}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((v) => {
            const areas = (rooms ?? []).filter((r) => r.venue_id === v.id)
            const withPlan = areas.filter((r) => r.floor_plan_image_url).length
            return (
              <li key={v.id}>
                <Link href={`/admin/venues/${v.id}`} className="block rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition-colors hover:border-brand-300">
                  <p className="font-serif text-xl font-semibold text-gray-900">{v.name}</p>
                  <p className="mt-1 text-sm text-gray-500">
                    {t('areasCount', { count: areas.length })} · {t('plansCount', { count: withPlan })}
                  </p>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
