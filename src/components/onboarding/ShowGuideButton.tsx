'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { supabase } from '@/lib/supabase/client'
import { GUIDE_META_KEY, readGuideState } from '@/lib/gettingStarted'

/** Settings → brings back the planner's "Getting started" guide after "Hide guide", then opens the home page. */
export default function ShowGuideButton() {
  const t = useTranslations('GettingStarted')
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const show = async () => {
    setBusy(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const all = readGuideState(user.user_metadata)
      const { error } = await supabase.auth.updateUser({ data: { [GUIDE_META_KEY]: { ...all, planner: { ...all.planner, hidden: false, collapsed: false } } } })
      if (error) { console.error('Getting started: could not show the guide again:', error); return }
      router.push('/planner')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }
  return (
    <button type="button" onClick={show} disabled={busy} className="rounded-full border border-gray-300 bg-white px-4 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40">
      {t('showAgain')}
    </button>
  )
}
