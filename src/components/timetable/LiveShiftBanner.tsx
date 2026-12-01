import { getLocale, getTranslations } from 'next-intl/server'
import { INTL_TAG, type Locale } from '@/i18n/config'
import type { DbProjectDay, DbTimetableShift } from '@/types/db'

/**
 * Server component: one line per day with live time changes (migration 071), e.g. "Dinner +20 min, Ceremony +15 min".
 * `applied`: the times on the page already include them (vendor views, run-down); otherwise the page shows the plan.
 */
export default async function LiveShiftBanner({ days, shifts, applied }: { days: DbProjectDay[]; shifts: DbTimetableShift[]; applied: boolean }) {
  if (shifts.length === 0) return null
  const t = await getTranslations('DayOf')
  const locale = (await getLocale()) as Locale
  const lines = days
    .map((d) => {
      const own = shifts.filter((s) => s.day_id === d.id).sort((a, b) => a.created_at.localeCompare(b.created_at))
      if (own.length === 0) return null
      const changes = own.map((s) => `${s.label} ${s.minutes > 0 ? '+' : ''}${s.minutes} min`).join(', ')
      const day = d.day_date ? new Date(`${d.day_date}T12:00:00`).toLocaleDateString(INTL_TAG[locale], { weekday: 'short', day: 'numeric', month: 'short' }) : d.label
      return { id: d.id, text: t(applied ? 'vendorBanner' : 'liveBanner', { day, changes }) }
    })
    .filter((x): x is { id: string; text: string } => !!x)
  if (lines.length === 0) return null
  return (
    <div className="space-y-1 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-sm text-brand-900 print:border-0 print:bg-transparent print:px-0" role="status">
      {lines.map((l) => <p key={l.id}>{l.text}</p>)}
    </div>
  )
}
