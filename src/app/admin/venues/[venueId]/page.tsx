import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import RoomFloorPlanManager from '@/components/venue/RoomFloorPlanManager'
import type { DbRoom } from '@/types/db'
import { AdminTitle } from '../../DirectoryList'

/** Admin edits the areas of a venue that has no manager. Once a manager is linked, the venue is theirs (RLS, migration 110). */
export default async function AdminVenueAreasPage({ params }: { params: Promise<{ venueId: string }> }) {
  const { venueId } = await params
  const t = await getTranslations('Admin')
  const supabase = await createClient()
  const [{ data: venue }, { count: managerCount }] = await Promise.all([
    supabase.from('venues').select('id, name').eq('id', venueId).maybeSingle(),
    supabase.from('venue_managers').select('id', { count: 'exact', head: true }).eq('venue_id', venueId),
  ])
  if (!venue) notFound()

  const back = (
    <Link href="/admin/venues" className="text-sm text-gray-500 hover:text-gray-900">
      ← {t('navVenues')}
    </Link>
  )

  if ((managerCount ?? 0) > 0) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 3xl:max-w-[88rem]">
        {back}
        <AdminTitle>{venue.name}</AdminTitle>
        <p className="rounded-2xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-500 shadow-sm">{t('venueNowLinked')}</p>
      </div>
    )
  }

  const { data: rooms } = await supabase.from('rooms').select('*').eq('venue_id', venueId).order('created_at')

  return (
    <div className="mx-auto max-w-6xl space-y-5 3xl:max-w-[88rem]">
      {back}
      <AdminTitle>{venue.name}</AdminTitle>
      <RoomFloorPlanManager venueId={venueId} rooms={(rooms as DbRoom[] | null) ?? []} areasOnly />
    </div>
  )
}
