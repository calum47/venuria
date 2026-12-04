'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { guide } from '@/lib/pageMap'

export type GuestsTab = 'guests' | 'staff' | 'rsvp' | 'diets'

/**
 * Tabs shared by the guest list page and the Diet count page. Guests ⇄ RSVP setup switch in place (nothing reloads,
 * nothing typed is lost) when `onSwitch` is given; Diet count is its own page.
 */
export default function GuestsTabs({ projectId, active, onSwitch, unsaved = false }: { projectId: string; active: GuestsTab; onSwitch?: (tab: 'guests' | 'staff' | 'rsvp') => void; unsaved?: boolean }) {
  const t = useTranslations('Guests')
  const base = `/planner/projects/${projectId}`
  const tabs: { key: GuestsTab; label: string; href: string }[] = [
    { key: 'guests', label: t('tabGuests'), href: `${base}/guests` },
    { key: 'staff', label: t('tabStaff'), href: `${base}/guests?tab=staff` },
    { key: 'rsvp', label: t('tabRsvpSetup'), href: `${base}/guests?tab=rsvp` },
    { key: 'diets', label: t('tabDietCount'), href: `${base}/diets` },
  ]
  const cls = (on: boolean) =>
    `relative -mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm transition-colors ${on ? 'border-brand-600 font-medium text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-900'}`
  return (
    <nav {...guide('gTabs')} className="flex gap-1 overflow-x-auto border-b border-gray-200 [scrollbar-width:none]" aria-label={t('tabsAria')}>
      {tabs.map((x) => {
        const on = x.key === active
        const dot = x.key === 'rsvp' && unsaved && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" title={t('unsavedShort')} aria-label={t('unsavedShort')} />
        return onSwitch && x.key !== 'diets' ? (
          <button key={x.key} type="button" aria-current={on ? 'page' : undefined} onClick={() => onSwitch(x.key as 'guests' | 'staff' | 'rsvp')} className={cls(on)}>
            {x.label}
            {dot}
          </button>
        ) : (
          <Link key={x.key} href={x.href} aria-current={on ? 'page' : undefined} className={cls(on)}>
            {x.label}
            {dot}
          </Link>
        )
      })}
    </nav>
  )
}
