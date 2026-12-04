'use client'

import LinkPassword from '@/components/links/LinkPassword'
import { displayUrl, type LinkItem } from '@/lib/projectLinks'
import { linkPassword } from './actions'

/** Websites the planner shared with the couple, with the password where one is needed. Read-only. */
export default function CoupleLinks({ links }: { links: LinkItem[] }) {
  return (
    <ul className="mt-3 divide-y divide-gray-100">
      {links.map((l) => (
        <li key={l.id} className="py-2.5 text-sm">
          <a href={l.url} target="_blank" rel="noopener noreferrer" className="block truncate font-medium text-gray-900 hover:text-brand-700">
            {l.label} <span aria-hidden className="text-gray-300">↗</span>
          </a>
          <span className="block truncate text-xs text-gray-400">{displayUrl(l.url)}</span>
          {l.hasPassword && <LinkPassword reveal={() => linkPassword(l.id)} />}
        </li>
      ))}
    </ul>
  )
}
