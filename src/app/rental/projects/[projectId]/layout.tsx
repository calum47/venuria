import { cookies } from 'next/headers'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { projectTitle } from '@/lib/projectTitle'
import { countdownLabel, daysUntil, formatDate } from '@/lib/projectDates'
import ProjectSidebar from '@/components/project/ProjectSidebar'
import VendorShell from '@/components/vendor/VendorShell'
import { SIDEBAR_COOKIE } from '@/lib/projectNav'
import { loadVendorProjectOnce } from './loadVendorProject'

/**
 * Every page of a project a vendor was added to: the vendor header, the project's section sidebar and one project header,
 * the same shape as the planner's project pages. Read-only for vendors.
 */
export default async function VendorProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const t = await getTranslations('ProjectNav')
  const tv = await getTranslations('VendorProjects')
  const tc = await getTranslations('Common')
  const tdates = await getTranslations('Dates')
  const vendorProject = await loadVendorProjectOnce(projectId)
  if (!vendorProject) {
    return (
      <main className="min-h-screen bg-gray-50 p-8">
        <p className="text-sm text-gray-500">{tv('noAccess')}</p>
      </main>
    )
  }
  const { ctx, project } = vendorProject
  const locale = (await getLocale()) as Locale
  const venue = project.venueName ?? tc('unknownVenue')
  const title = projectTitle(project.couple_names, venue)
  const days = project.event_date ? daysUntil(project.event_date) : null
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === 'collapsed'

  return (
    <VendorShell ctx={ctx}>
      <div className="lg:flex">
        <ProjectSidebar projectId={projectId} viewOnly side="vendor" initialCollapsed={collapsed} />
        <div className="min-w-0 flex-1">
          <header className="border-b border-gray-200 bg-white px-4 py-3 sm:px-6 print:hidden">
            <div className="mx-auto flex max-w-6xl items-center gap-4 3xl:max-w-[100rem]">
              <div className="min-w-0 flex-1">
                <Link href={`/rental/projects/${projectId}`} className="block truncate font-serif text-2xl font-semibold leading-tight text-gray-900 hover:text-brand-800">{title}</Link>
                <p className="truncate text-xs text-gray-500">
                  {project.couple_names?.trim() ? `${venue} · ` : ''}
                  {project.event_date ? formatDate(project.event_date, locale) : t('noEventDate')}
                  <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] uppercase tracking-wide text-amber-800">{t('viewOnly')}</span>
                </p>
              </div>
              {days !== null && (
                <div className="hidden shrink-0 text-right leading-none sm:block">
                  {days >= 0 ? (
                    <>
                      <span className="block font-serif text-3xl font-semibold text-brand-600">{days}</span>
                      <span className="mt-1 block text-[11px] text-gray-500">{t('daysToGo')}</span>
                    </>
                  ) : (
                    <span className="block text-xs text-gray-500">{countdownLabel(project.event_date!, tdates)}</span>
                  )}
                </div>
              )}
            </div>
          </header>
          {children}
        </div>
      </div>
    </VendorShell>
  )
}
