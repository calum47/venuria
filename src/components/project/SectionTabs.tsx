import Link from 'next/link'

/** Tabs that are views of one section (Timetable: schedule, run-down, live; Money: payments, budget). Each is its own page under the same project layout. */
export default function SectionTabs({ label, tabs, className = '' }: { label: string; tabs: { key: string; label: string; href: string; active: boolean }[]; className?: string }) {
  return (
    <nav aria-label={label} className={`flex gap-1 overflow-x-auto border-b border-gray-200 [scrollbar-width:none] ${className}`}>
      {tabs.map((x) => (
        <Link
          key={x.key}
          href={x.href}
          aria-current={x.active ? 'page' : undefined}
          className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm transition-colors ${x.active ? 'border-brand-600 font-medium text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
        >
          {x.label}
        </Link>
      ))}
    </nav>
  )
}

/** Schedule | Run-down | Live day, on all three Timetable pages. */
export function timetableTabs(projectId: string, active: 'grid' | 'rundown' | 'live', t: (k: 'viewGrid' | 'viewRundown' | 'viewLive') => string) {
  const base = `/planner/projects/${projectId}`
  return [
    { key: 'grid', label: t('viewGrid'), href: `${base}/timetable`, active: active === 'grid' },
    { key: 'rundown', label: t('viewRundown'), href: `${base}/rundown`, active: active === 'rundown' },
    { key: 'live', label: t('viewLive'), href: `${base}/live`, active: active === 'live' },
  ]
}

/** Payments | Budget, on both Money pages. */
export function moneyTabs(projectId: string, active: 'payments' | 'budget', t: (k: 'viewPayments' | 'viewBudget') => string) {
  const base = `/planner/projects/${projectId}`
  return [
    { key: 'payments', label: t('viewPayments'), href: `${base}/payments`, active: active === 'payments' },
    { key: 'budget', label: t('viewBudget'), href: `${base}/budget`, active: active === 'budget' },
  ]
}

/** Schedule | Run-down, on a vendor's two Timetable pages (vendors have no Live day). */
export function vendorTimetableTabs(projectId: string, active: 'grid' | 'rundown', t: (k: 'viewGrid' | 'viewRundown') => string) {
  const base = `/rental/projects/${projectId}`
  return [
    { key: 'grid', label: t('viewGrid'), href: `${base}/timetable`, active: active === 'grid' },
    { key: 'rundown', label: t('viewRundown'), href: `${base}/rundown`, active: active === 'rundown' },
  ]
}
