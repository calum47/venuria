'use client'

import Link from 'next/link'
import { useTranslations } from 'next-intl'

export type GuestsTab = 'guests' | 'diets' | 'staff'

/**
 * Tabs of the Guests section. Guests ⇄ Staff switch in place (nothing reloads, nothing typed is lost) when `onSwitch`
 * is given; Diets is its own page inside the same project layout. The RSVP page has its own sidebar entry.
 */
export default function GuestsTabs({ projectId, active, onSwitch }: { projectId: string; active: GuestsTab; onSwitch?: (tab: 'guests' | 'staff') => void }) {
  const t = useTranslations('Guests')
  const base = `/planner/projects/${projectId}`
  const tabs: { key: GuestsTab; label: string; href: string }[] = [
    { key: 'guests', label: t('tabGuests'), href: `${base}/guests` },
    { key: 'diets', label: t('tabDietCount'), href: `${base}/diets` },
    { key: 'staff', label: t('tabStaff'), href: `${base}/guests?tab=staff` },
  ]
  const cls = (on: boolean) =>
    `relative -mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm transition-colors ${on ? 'border-brand-600 font-medium text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-900'}`
  return (
    <nav data-tour="guest-tabs" className="flex gap-1 overflow-x-auto border-b border-gray-200 [scrollbar-width:none]" aria-label={t('tabsAria')}>
      {tabs.map((x) => {
        const on = x.key === active
        return onSwitch && x.key !== 'diets' ? (
          <button key={x.key} type="button" aria-current={on ? 'page' : undefined} onClick={() => onSwitch(x.key as 'guests' | 'staff')} className={cls(on)}>
            {x.label}
          </button>
        ) : (
          <Link key={x.key} href={x.href} aria-current={on ? 'page' : undefined} className={cls(on)}>
            {x.label}
          </Link>
        )
      })}
    </nav>
  )
}
