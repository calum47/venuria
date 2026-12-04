'use client'

import { useCallback, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { supabase } from '@/lib/supabase/client'
import { useOutsideClose } from './useOutsideClose'

/** The avatar menu: things used now and then (Settings with the team, the Vendor switch, sign out), kept out of the main bar. */
export default function AccountMenu({ name, roleLine, vendorName, vendorTag }: { name: string; roleLine: string; vendorName: string | null; vendorTag: boolean }) {
  const t = useTranslations('Nav')
  const router = useRouter()
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  useOutsideClose(ref, open, close)
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '·'
  const item = 'block rounded-md px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100'

  const signOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div ref={ref} className="relative" data-tour="account-menu">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={t('account')} className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800 hover:bg-brand-200">
        {initials}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-60 rounded-xl border border-gray-200 bg-white p-1 shadow-lg">
          <div className="px-3 py-2">
            <p className="truncate text-sm text-gray-900">{name}</p>
            <p className="truncate text-[11px] text-gray-400">{roleLine}</p>
          </div>
          <div className="my-1 border-t border-gray-100" />
          <Link href="/planner/settings" onClick={close} className={item}>{t('settings')}</Link>
          {vendorName && <Link href="/rental" onClick={close} title={t('switchToVendor', { name: vendorName })} className={item}>{t('plannerVendor')}</Link>}
          {vendorTag && <Link href="/rental/projects" onClick={close} className={item}>{t('vendorProjects')}</Link>}
          <div className="my-1 border-t border-gray-100" />
          <button type="button" onClick={signOut} className={`${item} w-full text-left text-gray-500`}>{t('signOut')}</button>
        </div>
      )}
    </div>
  )
}
