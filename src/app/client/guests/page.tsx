import { getTranslations } from 'next-intl/server'
import { requireCouple } from '../data'
import CoupleGuests, { type CoupleGuest } from './CoupleGuests'

/** The couple's guest list: add and remove people before the RSVP links go out, and tick who has been sent the link. */
export default async function CoupleGuestsPage() {
  const { ctx, admin } = await requireCouple()
  const t = await getTranslations('CoupleArea')
  const { data } = await admin
    .from('guests')
    .select('id, name, age_group, rsvp_status, rsvp_at, invitation_status, link_sent_at')
    .eq('project_id', ctx.projectId)
    .order('name')
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-semibold text-gray-900">{t('guestsTitle')}</h1>
        <p className="mt-0.5 text-sm text-gray-500">{t('guestsHint')}</p>
      </div>
      <CoupleGuests initial={(data ?? []) as CoupleGuest[]} />
    </div>
  )
}
