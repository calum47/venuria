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
        <header className="border-b border-gray-200 bg-white px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-6xl items-center gap-4 3xl:max-w-[100rem]">
            <div className="min-w-0 flex-1">
              <Link href={`/planner/projects/${projectId}`} className="block truncate font-serif text-2xl font-semibold leading-tight text-gray-900 hover:text-brand-800">{title}</Link>
              <p className="truncate text-xs text-gray-500">
                {project.coupleNames?.trim() ? `${venue} · ` : ''}
                {project.eventDate ? formatDate(project.eventDate, locale) : t('noEventDate')}
                {viewOnly && <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] uppercase tracking-wide text-amber-800">{t('viewOnly')}</span>}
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
                  <span className="block text-xs text-gray-500">{countdownLabel(project.eventDate!, tdates)}</span>
                )}
              </div>
            )}
            <Link href={`/planner/projects/${projectId}/furniture#export`} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-sm text-brand-800 hover:bg-brand-100">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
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
