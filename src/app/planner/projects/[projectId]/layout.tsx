import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { getProjectHeader } from '@/lib/projectHeader'
import { projectTitle } from '@/lib/projectTitle'
import { countdownLabel, daysUntil, formatDate } from '@/lib/projectDates'
import ProjectSidebar from '@/components/project/ProjectSidebar'
import { SIDEBAR_COOKIE } from '@/lib/projectNav'

/**
 * Every project page: one header (names, date, countdown, Export PDF) and the section sidebar, so any section
 * is one click from any other. The layout stays mounted while moving between sections; only the page below reloads.
 */
export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const project = await getProjectHeader(projectId)
  if (!project) notFound()
  // Readable but not as a planner = this login was added to the project as a vendor: that view lives on the vendor side.
  if (project.access === 'none') redirect(`/rental/projects/${projectId}`)
  const t = await getTranslations('ProjectNav')
  const tc = await getTranslations('Common')
  const tdates = await getTranslations('Dates')
  const locale = (await getLocale()) as Locale
  const venue = project.venueName ?? tc('unknownVenue')
  const title = projectTitle(project.coupleNames, venue)
  const days = project.eventDate ? daysUntil(project.eventDate) : null
  const viewOnly = project.access === 'view'
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === 'collapsed'

  return (
    <div className="lg:flex">
      <ProjectSidebar projectId={projectId} viewOnly={viewOnly} initialCollapsed={collapsed} />
      <div className="min-w-0 flex-1">
        <header className="border-b border-gray-200 bg-white px-4 py-4 sm:px-8">
          <div className="mx-auto flex max-w-6xl items-center gap-5 3xl:max-w-[100rem]">
            <div className="min-w-0 flex-1">
              <Link href={`/planner/projects/${projectId}`} className="block truncate font-serif text-[1.625rem] leading-tight text-gray-900 hover:text-brand-700">{title}</Link>
              <p className="mt-0.5 flex items-center gap-2 truncate text-[13px] text-gray-500">
                <span className="truncate">
                  {project.coupleNames?.trim() ? `${venue} · ` : ''}
                  {project.eventDate ? formatDate(project.eventDate, locale) : t('noEventDate')}
                </span>
                {viewOnly && <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-800 ring-1 ring-inset ring-amber-200 bg-amber-50">{t('viewOnly')}</span>}
              </p>
            </div>
            {days !== null && (
              <div className="hidden shrink-0 border-r border-gray-200 pr-5 text-right sm:block">
                {days >= 0 ? (
                  <>
                    <span className="block text-2xl font-semibold leading-none tracking-tight tabular-nums text-gray-900">{days}</span>
                    <span className="mt-1 block text-[11px] uppercase tracking-wide text-gray-500">{t('daysToGo')}</span>
                  </>
                ) : (
                  <span className="block text-xs text-gray-500">{countdownLabel(project.eventDate!, tdates)}</span>
                )}
              </div>
            )}
            <Link href={`/planner/projects/${projectId}/furniture#export`} className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-800 shadow-sm hover:bg-gray-50">
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-gray-500" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" />
              </svg>
              {t('exportPdf')}
            </Link>
          </div>
        </header>
        {children}
      </div>
    </div>
  )
}
