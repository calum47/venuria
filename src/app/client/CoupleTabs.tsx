'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'

const TABS = [
  { href: '/client', key: 'tabHome' },
  { href: '/client/seating', key: 'tabSeating' },
  { href: '/client/guests', key: 'tabGuests' },
  { href: '/client/timetable', key: 'tabTimetable' },
  { href: '/client/budget', key: 'tabBudget' },
  { href: '/client/inspo', key: 'tabInspo' },
  { href: '/client/documents', key: 'tabDocuments' },
] as const

export default function CoupleTabs() {
  const t = useTranslations('CoupleArea')
  const path = usePathname()
  return (
    <nav aria-label={t('menu')} className="flex w-full gap-1 overflow-x-auto [scrollbar-width:none]">
      {TABS.map((tab) => {
        const active = tab.href === '/client' ? path === '/client' : path.startsWith(tab.href)
        return (
          <Link key={tab.href} href={tab.href} className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${active ? 'bg-brand-50 font-medium text-brand-800' : 'text-gray-600 hover:bg-gray-100'}`}>
            {t(tab.key)}
          </Link>
        )
      })}
    </nav>
  )
}
