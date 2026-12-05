import { getTranslations } from 'next-intl/server'
import { requireCouple } from '../data'
import CoupleGuests, { type CoupleGuest } from './CoupleGuests'
import PageHeader from '../PageHeader'
import type { DbGuestDayAnswer, DbRsvpDay } from '@/types/db'
import { activeDays, answerMap } from '@/lib/rsvpDays'

/** The couple's guest list: add and remove people before the RSVP links go out, and tick who has been sent the link. */
export default async function CoupleGuestsPage() {
  const { ctx, admin } = await requireCouple()
  const t = await getTranslations('CoupleArea')
  const [{ data }, daysRes, answersRes, exclusionsRes] = await Promise.all([
    admin
      .from('guests')
      .select('id, name, age_group, rsvp_status, rsvp_at, invitation_status, link_sent_at')
      .eq('project_id', ctx.projectId)
      .order('name'),
    // Migration 107: the events guests answer for (empty before it has run, or with no extra event).
    admin.from('project_rsvp_days').select('id, name, position, is_main').eq('project_id', ctx.projectId).order('position'),
    admin.from('guest_day_answers').select('guest_id, day_id, attending').eq('project_id', ctx.projectId),
    // Migration 108: who is not invited to which extra event (empty before it has run).
    admin.from('guest_day_exclusions').select('guest_id, day_id').eq('project_id', ctx.projectId),
  ])
  const notInvited: Record<string, string[]> = {}
  for (const r of (exclusionsRes.error ? [] : exclusionsRes.data ?? []) as { guest_id: string; day_id: string }[]) (notInvited[r.guest_id] ??= []).push(r.day_id)
  const days = activeDays(daysRes.error ? [] : ((daysRes.data ?? []) as DbRsvpDay[])).map((d) => ({ id: d.id, name: d.name, isMain: d.is_main }))
  const answers = answerMap(answersRes.error ? [] : ((answersRes.data ?? []) as DbGuestDayAnswer[]))
  return (
    <div className="space-y-5">
      <PageHeader title={t('guestsTitle')} hint={t('guestsHint')} />
      <CoupleGuests initial={(data ?? []) as CoupleGuest[]} days={days} answers={answers} notInvited={notInvited} />
    </div>
  )
}
