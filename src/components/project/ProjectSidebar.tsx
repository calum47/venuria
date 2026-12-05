'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { HubIcon, type HubIconName } from '@/components/brand/HubIcon'
import { SIDEBAR_COOKIE, activeSection, sectionsFor, type ProjectSide } from '@/lib/projectNav'

/**
 * A project's sections. Desktop: a sticky column beside the page that collapses to icons (label on hover).
 * Phone: a scrollable strip under the header. `rail` = always icons (the editor, which needs the width).
 * `side` = whose sections: the planner's, or the vendor's read-only view of a project.
 */
export default function ProjectSidebar({
  projectId,
  viewOnly,
  rail = false,
  initialCollapsed = false,
  side = 'planner',
}: {
  projectId: string
  viewOnly: boolean
  rail?: boolean
  initialCollapsed?: boolean
  side?: ProjectSide
}) {
  const t = useTranslations('ProjectNav')
  const pathname = usePathname()
  const active = activeSection(pathname, projectId, side)
  const sections = sectionsFor(side).filter((s) => !(viewOnly && s.editOnly))
  const [collapsed, setCollapsed] = useState(initialCollapsed)

  function toggle() {
    const next = !collapsed
    setCollapsed(next)
    document.cookie = `${SIDEBAR_COOKIE}=${next ? 'collapsed' : 'open'}; path=/; max-age=31536000; samesite=lax`
  }

  if (rail) {
    return (
      <nav aria-label={t('sectionsLabel')} className="relative z-30 flex w-12 shrink-0 flex-col items-center gap-1 border-r border-gray-200 bg-white py-2">
        {sections.map((s) => (
          <IconLink key={s.key} href={s.href(projectId)} label={t(s.key)} icon={s.icon} on={s.key === active} bottom={s.key === 'settings'} />
        ))}
      </nav>
    )
  }

  return (
    <nav
      aria-label={t('sectionsLabel')}
      className={`flex gap-1 overflow-x-auto border-b border-gray-200 bg-white px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:sticky lg:top-0 lg:z-20 lg:h-[calc(100vh-3.5rem)] lg:shrink-0 lg:flex-col lg:gap-0.5 lg:border-b-0 lg:border-r lg:py-3 lg:transition-[width] ${
        collapsed ? 'lg:w-[3.75rem] lg:items-center lg:overflow-visible lg:px-2' : 'lg:w-56 lg:overflow-y-auto lg:px-3'
      }`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-label={collapsed ? t('expand') : t('collapse')}
        title={collapsed ? t('expand') : t('collapse')}
        className={`mb-2 hidden h-8 w-8 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 lg:flex ${collapsed ? '' : 'self-end'}`}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
          <path d="M9 4.5v15" />
          {collapsed ? <path d="m13 10 2 2-2 2" /> : <path d="m16 10-2 2 2 2" />}
        </svg>
      </button>
      {sections.map((s) => {
        const on = s.key === active
        if (collapsed) {
          return (
            <span key={s.key} className="contents">
              {/* Phone keeps the labelled strip; desktop shows the icon with a hover label. */}
              <Link
                href={s.href(projectId)}
                aria-current={on ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm lg:hidden ${on ? 'bg-brand-50 font-medium text-brand-800' : 'text-gray-600'}`}
              >
                <HubIcon name={s.icon} className={`h-4 w-4 shrink-0 ${on ? 'text-brand-600' : 'text-gray-400'}`} />
                {t(s.key)}
              </Link>
              <span className="hidden lg:contents">
                <IconLink href={s.href(projectId)} label={t(s.key)} icon={s.icon} on={on} bottom={s.key === 'settings'} />
              </span>
            </span>
          )
        }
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

/** Icon-only link with its label in a small bubble on hover or keyboard focus. */
function IconLink({ href, label, icon, on, bottom }: { href: string; label: string; icon: HubIconName; on: boolean; bottom?: boolean }) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={on ? 'page' : undefined}
      className={`group relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-colors ${on ? 'bg-brand-50 text-brand-700' : 'text-gray-500 hover:bg-gray-100 hover:text-gray-900'} ${bottom ? 'mt-auto' : ''}`}
    >
      <HubIcon name={icon} className="h-5 w-5" />
      <span
        role="tooltip"
        className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-md bg-gray-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {label}
      </span>
    </Link>
  )
}
