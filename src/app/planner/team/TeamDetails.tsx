'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import { updateMyTeam } from '@/app/planner/settings/actions'
import { teamCard, teamField, teamPrimary } from './TeamBits'

type Team = { id: string; name: string; currency: string; companyName: string | null; contactEmail: string | null }

/**
 * Team name, currency and the company details guests see on the RSVP page (moved here from Settings).
 * The manager edits them; everyone else reads them.
 */
export default function TeamDetails({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const t = useTranslations('Settings')
  const tt = useTranslations('Team')
  const tc = useTranslations('Common')
  const tip = useTranslations('Tips')
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [dirty, setDirty] = useState(false)

  const run = (fd: FormData) => {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const r = await updateMyTeam(fd)
      if (r.error) setError(r.error)
      else {
        setSaved(true)
        setDirty(false)
      }
    })
  }

  if (!canEdit) {
    const row = (label: string, value: string | null, mono = false) => (
      <div className="flex items-baseline justify-between gap-3 py-2.5">
        <dt className="text-xs text-gray-500">{label}</dt>
        <dd className={`min-w-0 truncate text-right text-sm text-gray-900 ${mono ? 'font-mono' : ''}`}>{value || '—'}</dd>
      </div>
    )
    return (
      <section className={`${teamCard} p-5`}>
        <h2 className="flex items-center gap-2 text-xl text-gray-900">{tt('teamDetails')}<InfoTip text={tip('teamDetails')} /></h2>
        <dl className="mt-2 divide-y divide-gray-100">
          {row(t('teamName'), team.name)}
          {row(t('currency'), team.currency, true)}
          {row(t('companyName'), team.companyName ?? team.name)}
          {row(t('contactEmailForGuestsData'), team.contactEmail)}
        </dl>
        <p className="mt-3 text-[11px] text-gray-400">{t('onlyTheTeamManagerCan')}</p>
      </section>
    )
  }

  return (
    <section className={`${teamCard} p-5`}>
      <h2 className="flex items-center gap-2 text-xl text-gray-900">{tt('teamDetails')}<InfoTip text={tip('teamDetails')} /></h2>
      <form action={run} onChange={() => { setDirty(true); setSaved(false) }} className="mt-4 space-y-5">
        <input type="hidden" name="teamId" value={team.id} />
        <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
          <div>
            <label htmlFor="td-name" className="mb-1 block text-xs font-medium text-gray-600">{t('teamName')}</label>
            <input id="td-name" name="name" defaultValue={team.name} required className={teamField} />
          </div>
          <div>
            <label htmlFor="td-cur" className="mb-1 block text-xs font-medium text-gray-600">{t('currency')}</label>
            <input id="td-cur" name="currency" defaultValue={team.currency} required maxLength={3} className={`${teamField} font-mono uppercase`} />
          </div>
        </div>

        <fieldset className="space-y-3 rounded-xl bg-gray-50 p-3.5">
          <legend className="sr-only">{tt('guestFacing')}</legend>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{tt('guestFacing')}</p>
            <p className="mt-0.5 text-xs text-gray-500">{t('shownToGuestsOnThe')}</p>
          </div>
          <div>
            <label htmlFor="td-co" className="mb-1 block text-xs font-medium text-gray-600">{t('companyName')}</label>
            <input id="td-co" name="companyName" defaultValue={team.companyName ?? ''} maxLength={120} placeholder={team.name} className={teamField} />
          </div>
          <div>
            <label htmlFor="td-mail" className="mb-1 block text-xs font-medium text-gray-600">{t('contactEmailForGuestsData')}</label>
            <input id="td-mail" name="contactEmail" type="email" defaultValue={team.contactEmail ?? ''} maxLength={200} placeholder="hello@yourcompany.com" className={teamField} />
          </div>
        </fieldset>

        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={isPending || !dirty} className={teamPrimary}>{isPending ? tc('saving') : tc('save')}</button>
          {saved && <span className="text-xs text-green-700">{t('saved')}</span>}
          {dirty && !isPending && <span className="text-xs text-amber-700">{tt('unsaved')}</span>}
        </div>
      </form>
    </section>
  )
}
