import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { formatDate } from '@/lib/projectDates'
import { requireCouple } from '../data'
import PageHeader from '../PageHeader'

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
    <div className="space-y-5">
      <PageHeader title={t('timetableTitle')} />
      {days.length === 0 && <p className="rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-500">{t('noTimetable')}</p>}
      {days.length > 1 && (
        <nav aria-label={t('timetableDays')} className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {days.map((d) => (
            <a key={d.id} href={`#day-${d.id}`} className="shrink-0 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700 hover:bg-gray-50">
              {d.label}
            </a>
          ))}
        </nav>
      )}
      {days.map((d) => {
        const items = blocks.filter((b) => b.day_id === d.id)
        return (
          <section key={d.id} id={`day-${d.id}`} className="scroll-mt-4 rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
            <header className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-gray-100 pb-3">
              <h2 className="text-2xl text-gray-900">{d.label}</h2>
              {d.day_date && <span className="text-sm capitalize text-gray-500">{formatDate(d.day_date, locale)}</span>}
            </header>
            {items.length === 0 ? (
              <p className="text-sm text-gray-500">{t('noItems')}</p>
            ) : (
              <ol className="relative">
                {items.map((b, i) => (
                  <li key={b.id} className="grid grid-cols-[5rem_1rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[6rem_1rem_minmax(0,1fr)]">
                    <span className="pt-0.5 text-right tabular-nums">
                      <span className="block whitespace-nowrap text-sm font-medium text-gray-900">{clock(b.start_min)}</span>
                      <span className="block whitespace-nowrap text-[11px] text-gray-400">{clock(b.end_min)}</span>
                    </span>
                    <span className="relative flex justify-center" aria-hidden>
                      {i < items.length - 1 && <span className="absolute top-3 bottom-0 w-px bg-brand-100" />}
                      <span className="relative mt-1.5 h-2.5 w-2.5 rounded-full border-2 border-brand-400 bg-white" />
                    </span>
                    <span className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 pb-4">
                      <span className="text-sm text-gray-900">{b.title}</span>
                      {b.vendor_id && vendorName.get(b.vendor_id) && (
                        <span className="rounded-full bg-gray-50 px-2 py-0.5 text-[11px] text-gray-600 ring-1 ring-inset ring-gray-200">{vendorName.get(b.vendor_id)}</span>
                      )}
                    </span>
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
