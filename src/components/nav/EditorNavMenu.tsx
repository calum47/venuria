'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { supabase } from '@/lib/supabase/client'

/** Compact planner nav for the editor toolbar (the same four places as the top bar, plus Settings). Project sections are on the rail. */
export default function EditorNavMenu() {
  const t = useTranslations('Nav')
  const tc = useTranslations('Common')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const router = useRouter()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])

  const signOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const item = 'block px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100 rounded-md'

  return (
    <div ref={ref} className="relative" data-tour="editor-menu">
      <button
        onClick={() => setOpen((v) => !v)}
        className="text-sm font-semibold text-gray-800 hover:text-gray-600 flex items-center gap-1"
        title={t('menu')}
      >
        ☰ Venuria
      </button>
      {open && (
        <div className="absolute left-0 top-full mt-1 w-44 bg-white border border-gray-200 rounded-lg shadow-lg p-1 z-50">
          <Link href="/planner" className={item} onClick={() => setOpen(false)}>{t('homeShort')}</Link>
          <Link href="/planner/tasks" className={item} onClick={() => setOpen(false)}>{t('tasks')}</Link>
          <Link href="/planner/vendors" className={item} onClick={() => setOpen(false)}>{t('vendors')}</Link>
          <Link href="/planner/stock" className={item} onClick={() => setOpen(false)}>{t('stock')}</Link>
          <Link href="/planner/settings" className={item} onClick={() => setOpen(false)}>{t('settings')}</Link>
          <div className="my-1 border-t border-gray-100" />
          <button onClick={signOut} className={`${item} w-full text-left text-gray-500`}>{tc('signOut')}</button>
        </div>
      )}
    </div>
  )
}
