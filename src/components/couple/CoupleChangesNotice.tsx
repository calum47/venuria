'use client'

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { INTL_TAG, type Locale } from '@/i18n/config'
import { getCoupleChanges, markCoupleChangesSeen, type CoupleChange } from '@/app/planner/coupleChangeActions'

/**
 * Pops up the couple's changes (guests added/removed, seats changed) since this planner last looked,
 * on the Guests page and in the 2D editor. "Got it" dismisses them until the couple changes something again.
 */
export default function CoupleChangesNotice({ projectId, area, floating = false }: { projectId: string; area: 'guests' | 'seating'; floating?: boolean }) {
  const t = useTranslations('CoupleNotice')
  const locale = useLocale() as Locale
  const [data, setData] = useState<{ username: string; changes: CoupleChange[]; more: number } | null>(null)

  useEffect(() => {
    let live = true
    getCoupleChanges(projectId, area).then((d) => live && setData(d), () => {})
    return () => {
      live = false
    }
  }, [projectId, area])

  if (!data || data.changes.length === 0) return null
  const dismiss = () => {
    setData(null)
    void markCoupleChangesSeen(projectId, area)
  }
  const when = (iso: string) => new Date(iso).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const text = (c: CoupleChange) => {
    const key = `${area}_${c.action}` as 'guests_added'
    return t.has(key) ? t(key, { name: c.name }) : `${c.action} · ${c.name}`
  }

  return (
    <div
      role="status"
      className={`${floating ? 'fixed bottom-4 right-4 z-50 w-80 shadow-xl' : 'w-full'} space-y-2 rounded-2xl border border-brand-200 bg-white p-4 text-sm`}
    >
      <p className="font-medium text-gray-900">{t(area === 'guests' ? 'titleGuests' : 'titleSeating', { name: data.username })}</p>
      <ul className="max-h-56 space-y-1 overflow-y-auto">
        {data.changes.map((c) => (
          <li key={c.id} className="flex justify-between gap-2 text-gray-700">
            <span className="min-w-0 truncate">{text(c)}</span>
            <span className="shrink-0 text-[11px] text-gray-400">{when(c.at)}</span>
          </li>
        ))}
      </ul>
      {data.more > 0 && <p className="text-xs text-gray-500">{t('more', { count: data.more })}</p>}
      <button type="button" onClick={dismiss} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700">{t('gotIt')}</button>
    </div>
  )
}
