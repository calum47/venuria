'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { HubIcon } from '@/components/brand/HubIcon'
import { PROJECT_SECTIONS, activeSection } from '@/lib/projectNav'

/**
 * A project's sections. Desktop: a sticky column beside the page. Phone: a scrollable strip under the header.
 * `rail` = icons only (the editor, which needs the width for the canvas).
 */
export default function ProjectSidebar({ projectId, viewOnly, rail = false }: { projectId: string; viewOnly: boolean; rail?: boolean }) {
  const t = useTranslations('ProjectNav')
  const pathname = usePathname()
  const active = activeSection(pathname, projectId)
  const sections = PROJECT_SECTIONS.filter((s) => !(viewOnly && s.editOnly))

  if (rail) {
    return (
      <nav aria-label={t('sectionsLabel')} data-tour="project-nav" className="flex w-12 shrink-0 flex-col items-center gap-1 border-r border-gray-200 bg-white py-2">
        {sections.map((s) => {
          const on = s.key === active
          return (
            <Link
              key={s.key}
              href={s.href(projectId)}
              title={t(s.key)}
              aria-label={t(s.key)}
              aria-current={on ? 'page' : undefined}
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${on ? 'bg-brand-50 text-brand-700' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'} ${s.key === 'settings' ? 'mt-auto' : ''}`}
            >
              <HubIcon name={s.icon} className="h-[18px] w-[18px]" />
            </Link>
          )
        })}
      </nav>
    )
  }

  return (
    <nav aria-label={t('sectionsLabel')} data-tour="project-nav" className="flex gap-1 overflow-x-auto border-b border-gray-200 bg-white px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:sticky lg:top-0 lg:h-[calc(100vh-3.5rem)] lg:w-56 lg:shrink-0 lg:flex-col lg:gap-0.5 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-3 lg:py-4">
      {sections.map((s) => {
        const on = s.key === active
        return (
          <Link
            key={s.key}
            href={s.href(projectId)}
            aria-current={on ? 'page' : undefined}
            className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-colors ${s.sub ? 'lg:pl-9 lg:text-[13px]' : ''} ${s.key === 'settings' ? 'lg:mt-auto' : ''} ${
              on ? 'bg-brand-50 font-medium text-brand-800' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
            }`}
          >
            <HubIcon name={s.icon} className={`h-4 w-4 shrink-0 ${s.sub ? 'lg:hidden' : ''} ${on ? 'text-brand-600' : 'text-gray-400'}`} />
            {t(s.key)}
          </Link>
        )
      })}
    </nav>
  )
}
