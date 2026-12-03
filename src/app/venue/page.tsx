import { createClient } from '@/lib/supabase/server'
import VenueHeader from '@/components/venue/VenueHeader'
import RoomFloorPlanManager from '@/components/venue/RoomFloorPlanManager'
import { DbRoom } from '@/types/db'
import { getTranslations } from 'next-intl/server'
import GettingStarted from '@/components/onboarding/GettingStarted'
import { venueGuide } from '@/lib/gettingStartedServer'
import { roleState } from '@/lib/gettingStarted'

export default async function VenuePage() {
  const t = await getTranslations('Venue')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return (
      <main className="min-h-screen bg-gray-50 p-8">
        <p className="text-sm text-gray-500">{t('notSignedIn')}</p>
      </main>
    )
  }

  const { data: venueManager } = await supabase
    .from('venue_managers')
    .select('venue_id, venues(name)')
    .eq('user_id', user.id)
    .maybeSingle()

  const venueId = venueManager?.venue_id as string | undefined
  const venueName = (venueManager as { venues: { name: string } | null } | null)?.venues?.name

  const rooms = venueId
    ? ((
        await supabase.from('rooms').select('*').eq('venue_id', venueId).order('created_at')
      ).data as DbRoom[] | null) ?? []
    : []

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <VenueHeader venueName={venueName ?? null} />
      <main className="flex-1 px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-5xl 3xl:max-w-[88rem] space-y-5">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900">{venueName ?? t('venueManager')}</h1>
            <p className="mt-1 text-sm text-gray-500">{t('venueManager')} · {user.email}</p>
          </div>
          {!venueId ? (
            <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{t('noVenueIsLinkedTo')}</p>
          ) : (
            <>
              <GettingStarted role="venue" steps={venueGuide(rooms)} initial={roleState(user.user_metadata, 'venue')} />
              <div id="venue-areas" className="scroll-mt-4">
                <RoomFloorPlanManager venueId={venueId} rooms={rooms} />
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
