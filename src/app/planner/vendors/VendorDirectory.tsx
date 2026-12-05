'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'

export type DirectoryVendor = {
  id: string
  name: string
  colour: string
  categoryId: string | null
  categoryName: string | null
  contactName: string | null
  phone: string | null
  email: string | null
  instagram: string | null
  weddings: number
  /** Formatted date of the next upcoming wedding, if any. */
  next: string | null
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * The vendor list on the left of the Vendors page: search, a category filter and one slim row per vendor.
 * On wide screens a row shows the vendor in the pane beside the list (?v=); on phones it opens the vendor's own page.
 */
export default function VendorDirectory({ vendors, categories, selectedId }: { vendors: DirectoryVendor[]; categories: { id: string; name: string }[]; selectedId: string | null }) {
  const t = useTranslations('VendorLibrary')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('all')

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const v of vendors) m.set(v.categoryId ?? 'none', (m.get(v.categoryId ?? 'none') ?? 0) + 1)
    return m
  }, [vendors])
  const options = [
    { id: 'all', name: t('all'), count: vendors.length },
    ...categories.filter((c) => counts.has(c.id)).map((c) => ({ id: c.id, name: c.name, count: counts.get(c.id)! })),
    ...(counts.has('none') ? [{ id: 'none', name: t('uncategorised'), count: counts.get('none')! }] : []),
  ]

  const needle = norm(q.trim())
  const shown = vendors.filter((v) => {
    if (cat !== 'all' && (v.categoryId ?? 'none') !== cat) return false
    if (!needle) return true
    return [v.name, v.contactName, v.email, v.instagram, v.categoryName].some((s) => s && norm(s).includes(needle))
  })

  const row = (v: DirectoryVendor) => {
    const noContact = !v.contactName && !v.phone && !v.email && !v.instagram
    return (
      <>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-serif text-sm font-semibold text-white" style={{ background: v.colour }} aria-hidden>
          {v.name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-gray-900">{v.name}</span>
          <span className="block truncate text-xs text-gray-500">
            {v.categoryName ? v.categoryName : <span className="text-brand-600">{t('uncategorised')}</span>}
            {v.weddings > 0 && <> · {t('weddings', { count: v.weddings })}</>}
          </span>
        </span>
        {noContact && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-300" title={t('noContact')} aria-label={t('noContact')} />}
      </>
    )
  }

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm lg:max-h-[calc(100dvh-7rem)]">
      <div className="flex gap-2 border-b border-gray-100 p-3">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('search')}
          aria-label={t('search')}
          className="min-w-0 flex-1 rounded-full border border-gray-300 bg-white px-4 py-1.5 text-sm text-gray-900"
        />
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          aria-label={t('category')}
          className="w-28 shrink-0 rounded-full border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700"
        >
          {options.map((o) => (
            <option key={o.id} value={o.id}>{o.name} ({o.count})</option>
          ))}
        </select>
      </div>
      {shown.length === 0 ? (
        <p className="px-4 py-5 text-sm text-gray-500">{t('noMatches')}</p>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-gray-100 overflow-y-auto">
          {shown.map((v) => {
            const on = v.id === selectedId
            return (
              <li key={v.id}>
                <Link href={`/planner/vendors/${v.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 lg:hidden">
                  {row(v)}
                </Link>
                <Link
                  href={`/planner/vendors?v=${v.id}`}
                  scroll={false}
                  aria-current={on ? 'true' : undefined}
                  className={`hidden items-center gap-3 px-4 py-2.5 lg:flex ${on ? 'bg-brand-50 shadow-[inset_3px_0_0_var(--color-brand-600)]' : 'hover:bg-gray-50'}`}
                >
                  {row(v)}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
