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

/** Search + category chips over a grid of vendor cards. Each card is a link to the vendor's page (no side panel). */
export default function VendorDirectory({ vendors, categories }: { vendors: DirectoryVendor[]; categories: { id: string; name: string }[] }) {
  const t = useTranslations('VendorLibrary')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<string>('all')

  const counts = useMemo(() => {
    const m = new Map<string, number>()
    for (const v of vendors) m.set(v.categoryId ?? 'none', (m.get(v.categoryId ?? 'none') ?? 0) + 1)
    return m
  }, [vendors])
  const chips = [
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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('search')}
          aria-label={t('search')}
          className="w-full rounded-full border border-gray-300 bg-white px-4 py-1.5 text-sm text-gray-900 sm:w-64"
        />
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              aria-pressed={cat === c.id}
              className={`rounded-full px-3 py-1 text-sm transition-colors ${cat === c.id ? 'bg-brand-600 text-white' : 'border border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-900'}`}
            >
              {c.name} <span className={cat === c.id ? 'text-white/70' : 'text-gray-400'}>{c.count}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-gray-500">{t('noMatches')}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {shown.map((v) => (
            <li key={v.id}>
              <Link
                href={`/planner/vendors/${v.id}`}
                className="flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:border-brand-200 hover:shadow"
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-serif text-lg font-semibold text-white" style={{ background: v.colour }} aria-hidden>
                    {v.name.trim().charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-gray-900">{v.name}</span>
                    <span className="block truncate text-xs text-gray-500">{v.categoryName ?? t('uncategorised')}</span>
                  </span>
                </div>
                <div className="mt-3 min-h-[2.5rem] space-y-0.5 text-xs text-gray-600">
                  {v.contactName && <p className="truncate">{v.contactName}</p>}
                  {(v.phone || v.email) && <p className="truncate text-gray-500">{[v.phone, v.email].filter(Boolean).join(' · ')}</p>}
                  {!v.contactName && !v.phone && !v.email && v.instagram && <p className="truncate text-gray-500">{v.instagram}</p>}
                  {!v.contactName && !v.phone && !v.email && !v.instagram && <p className="text-gray-300">{t('noContact')}</p>}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5 text-xs">
                  <span className="text-gray-500">{t('weddings', { count: v.weddings })}</span>
                  {v.next && <span className="truncate text-brand-700">{t('nextWedding', { date: v.next })}</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
