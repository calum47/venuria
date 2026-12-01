import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { formatDate } from '@/lib/projectDates'
import { requireCouple } from '../data'

/** The day plan, read-only: times, titles and vendor names. No contact details, notes or materials. */
export default async function CoupleTimetablePage() {
  const { ctx, admin } = await requireCouple()
  const t = await getTranslations('CoupleArea')
  const locale = (await getLocale()) as Locale
  const [daysRes, blocksRes] = await Promise.all([
    admin.from('project_days').select('id, label, day_date, position').eq('project_id', ctx.projectId).order('position'),
    admin.from('timetable_blocks').select('id, day_id, title, start_min, end_min, vendor_id').eq('project_id', ctx.projectId).order('start_min'),
  ])
  const blocks = (blocksRes.data ?? []) as { id: string; day_id: string; title: string; start_min: number; end_min: number; vendor_id: string | null }[]
  const vendorIds = [...new Set(blocks.map((b) => b.vendor_id).filter((x): x is string => !!x))]
  const { data: vendors } = vendorIds.length ? await admin.from('team_vendors').select('id, name').in('id', vendorIds) : { data: [] as { id: string; name: string }[] }
  const vendorName = new Map((vendors ?? []).map((v) => [v.id, v.name]))
  const clock = (min: number) => {
    const m = ((min % 1440) + 1440) % 1440
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}${min >= 1440 ? ' (+1)' : ''}`
  }
  const days = (daysRes.data ?? []) as { id: string; label: string; day_date: string | null }[]

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold text-gray-900">{t('timetableTitle')}</h1>
      {days.length === 0 && <p className="text-sm text-gray-500">{t('noTimetable')}</p>}
      {days.map((d) => {
        const items = blocks.filter((b) => b.day_id === d.id)
        return (
          <section key={d.id} className="space-y-2 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
            <h2 className="text-lg font-medium text-gray-900">
              {d.label}
              {d.day_date ? <span className="ml-2 text-sm font-normal text-gray-500">{formatDate(d.day_date, locale)}</span> : null}
            </h2>
            {items.length === 0 ? (
              <p className="text-sm text-gray-500">{t('noItems')}</p>
            ) : (
              <ol className="divide-y divide-gray-100">
                {items.map((b) => (
                  <li key={b.id} className="flex flex-wrap gap-x-4 gap-y-0.5 py-2 text-sm">
                    <span className="w-32 shrink-0 tabular-nums text-gray-500">{clock(b.start_min)}–{clock(b.end_min)}</span>
                    <span className="min-w-0 flex-1 text-gray-900">{b.title}</span>
                    {b.vendor_id && vendorName.get(b.vendor_id) && <span className="text-xs text-gray-500">{vendorName.get(b.vendor_id)}</span>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )
      })}
    </div>
  )
}
