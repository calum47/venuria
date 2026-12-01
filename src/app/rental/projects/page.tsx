import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { createClient } from '@/lib/supabase/server'
import { getVendorContext } from '@/lib/supabase/vendorContext'
import { formatDate, countdownLabel } from '@/lib/projectDates'
import { projectTitle } from '@/lib/projectTitle'
import { daysUntil } from '@/lib/projectDates'
import VendorShell from '@/components/vendor/VendorShell'

/** The projects a planner has added this vendor to. RLS only returns those. */
export default async function VendorProjectsPage() {
  const t = await getTranslations('VendorProjects')
  const tdates = await getTranslations('Dates')
  const tc = await getTranslations('Common')
  const locale = (await getLocale()) as Locale
  const supabase = await createClient()
  const ctx = await getVendorContext(supabase)
  if (!ctx) {
    return (
      <main className="min-h-screen bg-gray-50 p-8">
        <p className="text-sm text-gray-500">{t('noAccess')}</p>
      </main>
    )
  }

  const { data: rows } = await supabase
    .from('project_vendors')
    .select('project_id, projects(id, event_date, couple_names, venues(name))')
    .eq('rental_company_id', ctx.companyId)
  type P = { id: string; event_date: string | null; couple_names: string | null; venues: { name: string } | null }
  const projects = (rows ?? [])
    .map((r) => r.projects as unknown as P | null)
    .filter((p): p is P => !!p)
    .sort((a, b) => (a.event_date ?? '9999').localeCompare(b.event_date ?? '9999'))

  return (
    <VendorShell ctx={ctx}>
      <main className="px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-4xl 3xl:max-w-[80rem] space-y-5">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900">{t('title')}</h1>
            <p className="mt-1 text-sm text-gray-500">{t('subtitle')}</p>
          </div>
          {projects.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-8 text-center text-sm text-gray-500">{t('none')}</p>
          ) : (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              {projects.map((p) => {
                const venue = p.venues?.name ?? tc('unknownVenue')
                const past = p.event_date ? daysUntil(p.event_date) < 0 : false
                return (
                  <li key={p.id}>
                    <Link href={`/rental/projects/${p.id}`} className={`flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-gray-50/70 ${past ? 'opacity-50' : ''}`}>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-gray-900">{projectTitle(p.couple_names, venue)}</p>
                        <p className="truncate text-sm text-gray-500">
                          {p.couple_names?.trim() ? `${venue} · ` : ''}
                          {p.event_date ? formatDate(p.event_date, locale) : t('noDate')}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {p.event_date && (
                          <span className={`rounded-full px-2.5 py-0.5 text-xs ${past ? 'bg-gray-100 text-gray-500' : 'bg-brand-50 text-brand-800'}`}>{countdownLabel(p.event_date, tdates)}</span>
                        )}
                        <span aria-hidden className="text-gray-300">›</span>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </main>
    </VendorShell>
  )
}
