import Link from 'next/link'
import { HubIcon, type HubIconName } from '@/components/brand/HubIcon'

/** Shared look for clickable cards on the project hub. */
export const hubCardClass =
  'block rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md'

export function HubCard({
  href,
  icon,
  title,
  hint,
  hintClass = 'text-gray-500',
}: {
  href: string
  icon: HubIconName
  title: string
  hint: string
  hintClass?: string
}) {
  return (
    <Link href={href} className={hubCardClass}>
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <HubIcon name={icon} />
      </span>
      <p className="mt-3 font-medium text-gray-900">{title}</p>
      <p className={`mt-1 text-sm ${hintClass}`}>{hint}</p>
    </Link>
  )
}

/** Compact horizontal tile for the planner project hub: icon beside title and one status line. */
export function HubTile({
  href,
  icon,
  title,
  hint,
  hintClass = 'text-gray-500',
}: {
  href: string
  icon: HubIconName
  title: string
  hint: string
  hintClass?: string
}) {
  return (
    <Link href={href} className="flex h-full items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm transition hover:border-brand-300 hover:shadow-md">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <HubIcon name={icon} />
      </span>
      <span className="min-w-0">
        <span className="block font-medium text-gray-900">{title}</span>
        <span className={`block text-xs ${hintClass}`}>{hint}</span>
      </span>
    </Link>
  )
}
