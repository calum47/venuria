import { getTranslations } from 'next-intl/server'
import { requireCouple } from '../data'
import CoupleGuests, { type CoupleGuest } from './CoupleGuests'
import PageHeader from '../PageHeader'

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
    <div className="space-y-5">
      <PageHeader title={t('guestsTitle')} hint={t('guestsHint')} />
      <CoupleGuests initial={(data ?? []) as CoupleGuest[]} />
    </div>
  )
}
