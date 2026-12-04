import Link from 'next/link'
import { HubIcon, type HubIconName } from '@/components/brand/HubIcon'
import { guide, type PageMapKey } from '@/lib/pageMap'

/** A main card on the project hub: icon, title, one status line, and an optional thin progress bar. */
export function BigCard({
  href,
  icon,
  title,
  hint,
  hintClass = 'text-gray-500',
  progress,
  guideKey,
  start = false,
}: {
  href: string
  icon: HubIconName
  title: string
  hint: string
  hintClass?: string
  /** 0-100 */
  progress?: number
  /** Labelled by the page map (lib/pageMap.ts); `start` = where to begin on a new project. */
  guideKey?: PageMapKey
  start?: boolean
}) {
  return (
    <Link href={href} {...(guideKey ? guide(guideKey, start) : {})} className="flex h-full flex-col justify-center gap-1 rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm transition hover:border-brand-300 hover:shadow-md">
      <span className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600"><HubIcon name={icon} /></span>
        <span className="font-serif text-xl font-semibold text-gray-900">{title}</span>
      </span>
      <span className={`pl-12 text-sm ${hintClass}`}>{hint}</span>
      {progress !== undefined && (
        <span aria-hidden className="ml-12 mt-1 block h-1.5 overflow-hidden rounded-full bg-gray-100">
          <span className="block h-full rounded-full bg-brand-500" style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </span>
      )}
    </Link>
  )
}

/** A secondary card: smaller, title and a short hint. */
export function SmallCard({ href, icon, title, hint, hintClass = 'text-gray-500' }: { href: string; icon: HubIconName; title: string; hint: string; hintClass?: string }) {
  return (
    <Link href={href} className="flex h-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-3 shadow-sm transition hover:border-brand-300 hover:shadow-md">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600"><HubIcon name={icon} /></span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-gray-900">{title}</span>
        <span className={`block truncate text-xs ${hintClass}`}>{hint}</span>
      </span>
    </Link>
  )
}

/** One collapsed row (Venue Areas, Vendors, Couple access, Orders): click anywhere on it to open. */
export function HubSection({
  title,
  helper,
  status,
  statusClass = 'text-gray-400',
  dataTour,
  guideKey,
  children,
}: {
  title: string
  helper?: string
  status?: string
  statusClass?: string
  dataTour?: string
  guideKey?: PageMapKey
  children: React.ReactNode
}) {
  return (
    <details data-tour={dataTour} {...(guideKey ? guide(guideKey) : {})} className="group border-b border-gray-100 last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5 hover:bg-gray-50 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-lg font-semibold text-gray-900">{title}</span>
          {helper && <span className="block text-xs text-gray-500">{helper}</span>}
        </span>
        {status && <span className={`shrink-0 text-xs ${statusClass}`}>{status}</span>}
        <span aria-hidden className="shrink-0 text-gray-400 transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <div className="border-t border-gray-100 bg-gray-50/40 px-5 py-4">{children}</div>
    </details>
  )
}

export { Link }
