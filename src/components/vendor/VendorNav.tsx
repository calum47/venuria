'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { SignOutButton } from '@/components/auth/SignOutButton'
import { Rings } from '@/components/brand/Rings'
import VendorBell from './VendorBell'

type Props = {
  companyName: string
  isPlanner: boolean
  hasVendorStock: boolean
  kind: 'rental' | 'vendor'
  pendingCount: number
}

/** The vendor's header: same look as the planner's, with the current page highlighted. */
export default function VendorNav({ companyName, isPlanner, hasVendorStock, kind, pendingCount }: Props) {
  const pathname = usePathname()
  const t = useTranslations('VendorProjects')
  const item = (href: string, active: boolean, children: React.ReactNode) => (
    <Link
      href={href}
      className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition-colors ${active ? 'bg-brand-50 font-medium text-brand-800' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'}`}
    >
      {children}
    </Link>
  )
  return (
    <header className="border-b border-brand-100 bg-white">
      <div className="mx-auto flex max-w-5xl 3xl:max-w-[100rem] flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 sm:px-6 md:h-14 md:flex-nowrap md:py-0">
        <Link href={isPlanner ? '/planner' : '/rental'} className="mr-2 flex items-center gap-2 text-gray-900 md:mr-4" aria-label="Venuria">
          <Rings className="h-5 w-7 text-brand-500" />
          <span className="font-serif text-2xl font-semibold leading-none tracking-tight">Venuria</span>
        </Link>
        {/* On phones the links drop to their own scrollable row under the logo. */}
        <nav className="order-last flex w-full items-center gap-1 overflow-x-auto pb-1 [scrollbar-width:none] md:order-none md:w-auto md:overflow-visible md:pb-0 [&::-webkit-scrollbar]:hidden">
          {item('/rental/projects', pathname.startsWith('/rental/projects'), t('myProjects'))}
          {/* A rental company leads with its furniture, a vendor with its stock of products. */}
          {kind === 'rental' && hasVendorStock && item('/rental/furniture', pathname.startsWith('/rental/furniture'), t('furniturePage'))}
          {item('/rental/stock', pathname.startsWith('/rental/stock'), t('stockPage'))}
          {kind !== 'rental' && hasVendorStock && item('/rental/furniture', pathname.startsWith('/rental/furniture'), t('furniturePage'))}
          {item('/rental/requests', pathname.startsWith('/rental/requests'),
            <>
              {t('requests')}
              {pendingCount > 0 && <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-xs text-white">{pendingCount}</span>}
            </>,
          )}
          {item('/rental/settings', pathname.startsWith('/rental/settings'), t('settings'))}
          {isPlanner && item('/planner', false, t('plannerSide'))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <VendorBell />
          <span className="hidden text-sm text-gray-500 sm:block">{companyName}</span>
          <SignOutButton />
        </div>
      </div>
    </header>
  )
}
