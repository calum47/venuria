import { getTranslations } from 'next-intl/server'
import { CreateVenueForm } from '../CreateVenueForm'
import VenueTimezoneSelect from '../VenueTimezoneSelect'
import { DirectoryList, AdminTitle } from '../DirectoryList'
import { loadAdminDirectory } from '../adminData'
import { DeleteVenueButton } from '../DeleteDialogs'

export default async function AdminAllVenuesPage() {
  const t = await getTranslations('Admin')
  const { venues, venueManagers } = await loadAdminDirectory()

  return (
    <div className="mx-auto max-w-6xl space-y-6 3xl:max-w-[88rem]">
      <AdminTitle>{t('sideAllVenues')}</AdminTitle>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <CreateVenueForm />
        <DirectoryList
          title={t('venuesCount', { count: venues.length })}
          empty={t('noVenuesYet')}
          rows={venues.map((v) => {
            const managers = venueManagers.filter((m) => m.venue_id === v.id)
            return {
              id: v.id,
              primary: v.name,
              secondary: managers.length ? managers.map((m) => m.name).join(', ') : t('noManagerYet'),
              side: v.max_capacity_persons != null ? t('maxSuffix', { count: v.max_capacity_persons }) : '—',
              // Once a venue manager is linked, the venue is theirs to edit (migration 110); the admin can only delete it.
              control: (
                <>
                  {managers.length === 0 ? (
                    <VenueTimezoneSelect venueId={v.id} timezone={v.timezone ?? 'Europe/Madrid'} />
                  ) : (
                    <span className="text-xs text-gray-400">{v.timezone ?? 'Europe/Madrid'}</span>
                  )}
                  <DeleteVenueButton venueId={v.id} label={v.name} />
                </>
              ),
            }
          })}
        />
      </div>
    </div>
  )
}
