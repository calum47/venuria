'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import NotificationBell from '@/components/nav/NotificationBell'
import { Rings } from '@/components/brand/Rings'
import type { PlannerRole } from '@/lib/supabase/plannerContext'
import ProjectSwitcher from './ProjectSwitcher'
import SearchDialog from './SearchDialog'
import AccountMenu from './AccountMenu'

type Props = {
  plannerName: string
  role: PlannerRole
  teamName: string
  /** Set when this login is also a Vendor: shows the Planner / Vendor switch in the account menu. */
  vendorName: string | null
  /** The login is a Vendor (tag on): show its "Vendor projects" link even without a Vendor page. */
  vendorTag?: boolean
}

/**
 * Top bar on every planner screen: which wedding (switcher), the four places used daily (Home, Tasks, Vendors, Stock),
 * search, the bell and the account menu. Project sections live in the project's own sidebar.
 */
export default function PlannerNav({ plannerName, role, teamName, vendorName, vendorTag = false }: Props) {
  const pathname = usePathname()
  const t = useTranslations('Nav')
  const tRoles = useTranslations('Roles')
  const item = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors ${
        active ? 'bg-gray-100 font-medium text-gray-900' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
      }`}
    >
      {label}
    </Link>
  )

  return (
    <header className="md:sticky md:top-0 z-40 border-b border-gray-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <div className="px-4 sm:px-6 py-2 md:py-0 md:h-14 flex flex-wrap md:flex-nowrap items-center gap-x-2 gap-y-1">
        <Link href="/planner" className="mr-1 md:mr-3 flex items-center gap-2 text-gray-900" aria-label={t('home')}>
          <Rings className="h-5 w-7 text-brand-600" />
          <span className="hidden sm:inline font-serif text-[1.375rem] leading-none tracking-tight">Venuria</span>
        </Link>

        <ProjectSwitcher />

        {/* On phones the links drop to their own scrollable row under the logo. */}
        <nav aria-label={t('main')} className="order-last md:order-none w-full md:w-auto md:ml-2 flex items-center gap-1 overflow-x-auto md:overflow-visible pb-1 md:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {item('/planner', t('homeShort'), pathname === '/planner')}
          {item('/planner/tasks', t('tasks'), pathname.startsWith('/planner/tasks'))}
          {item('/planner/vendors', t('vendors'), pathname.startsWith('/planner/vendors'))}
          {item('/planner/stock', t('stock'), pathname.startsWith('/planner/stock'))}
        </nav>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <SearchDialog />
          <NotificationBell />
          <AccountMenu name={plannerName} roleLine={`${tRoles(role)} · ${teamName}`} vendorName={vendorName} vendorTag={vendorTag} />
        </div>
      </div>
    </header>
  )
}
