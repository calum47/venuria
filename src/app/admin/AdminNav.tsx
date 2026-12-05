'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Rings } from '@/components/brand/Rings'
import { SignOutButton } from '@/components/auth/SignOutButton'

/** Admin shell: the three daily places in the top bar, record management in the side menu. */
export default function AdminNav({ email, children }: { email: string; children: ReactNode }) {
  const pathname = usePathname()
  const t = useTranslations('Admin')

  const top = (href: string, label: string, active: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors ${
        active ? 'bg-brand-50 font-medium text-brand-800' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
      }`}
    >
      {label}
    </Link>
  )
  const side = (href: string, label: string) => {
    const active = pathname === href || pathname.startsWith(`${href}/`)
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-colors ${
          active ? 'bg-brand-50 font-medium text-brand-800' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
        }`}
      >
        {label}
      </Link>
    )
  }

  return (
    <>
      <header className="border-b border-brand-100 bg-white">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 sm:px-6 md:h-14 md:flex-nowrap md:py-0">
          <Link href="/admin" className="mr-1 flex items-center gap-2 text-gray-900 md:mr-3" aria-label={t('navHome')}>
            <Rings className="h-5 w-7 text-brand-500" />
            <span className="hidden font-serif text-2xl font-semibold leading-none tracking-tight sm:inline">Venuria</span>
            <span className="hidden text-xs uppercase tracking-wide text-gray-400 sm:inline">{t('adminBadge')}</span>
          </Link>
          <nav aria-label={t('navMain')} className="order-last flex w-full items-center gap-1 overflow-x-auto pb-1 [scrollbar-width:none] md:order-none md:ml-2 md:w-auto md:overflow-visible md:pb-0 [&::-webkit-scrollbar]:hidden">
            {top('/admin', t('navHome'), pathname === '/admin')}
            {top('/admin/venues', t('navVenues'), pathname.startsWith('/admin/venues'))}
            {top('/admin/rsvp-lookups', t('navRsvpLookups'), pathname.startsWith('/admin/rsvp-lookups'))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-xs text-gray-500 lg:inline">{email}</span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <div className="flex flex-1 flex-col md:flex-row">
        <aside className="border-b border-gray-200 bg-white md:w-56 md:shrink-0 md:border-b-0 md:border-r">
          <p className="hidden px-5 pb-1 pt-5 text-[11px] font-medium uppercase tracking-wide text-gray-400 md:block">{t('sideManage')}</p>
          <nav aria-label={t('sideManage')} className="flex gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none] md:flex-col md:overflow-visible md:py-1 [&::-webkit-scrollbar]:hidden">
            {side('/admin/accounts', t('sideAccounts'))}
            {side('/admin/all-venues', t('sideAllVenues'))}
            {side('/admin/companies', t('sideCompanies'))}
            {side('/admin/access', t('sideAccess'))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-10">{children}</main>
      </div>
    </>
  )
}
