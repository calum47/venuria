'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { createVendor } from '@/lib/supabase/timetableQueries'
import type { DbTeamCategory } from '@/types/db'

const COLOURS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6', '#ef4444', '#84cc16']
const field = 'rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900'

/** "New vendor" on the Vendors page: a name and an optional category; the rest is filled in later. */
export default function NewVendorForm({ teamId, categories }: { teamId: string; categories: Pick<DbTeamCategory, 'id' | 'name'>[] }) {
  const t = useTranslations('VendorLibrary')
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="rounded-full bg-brand-600 px-3.5 py-1.5 text-sm text-white hover:bg-brand-700">
        + {t('newVendor')}
      </button>
    )
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError(t('nameRequired'))
    setBusy(true)
    setError(null)
    try {
      const v = await createVendor(teamId, {
        name,
        colour: COLOURS[Math.floor(Math.random() * COLOURS.length)],
        contact_name: null,
        phone: null,
        email: null,
        instagram: null,
        notes: null,
        category_id: categoryId || null,
      })
      // Phones open the vendor's own page; wider screens show it beside the list.
      router.push(window.matchMedia('(min-width: 1024px)').matches ? `/planner/vendors?v=${v.id}&new=1` : `/planner/vendors/${v.id}?new=1`)
    } catch (err) {
      const code = typeof err === 'object' && err && 'code' in err ? (err as { code?: string }).code : undefined
      setError(code === '23505' ? t('alreadyExists') : t('couldNotSave'))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('vendorName')} maxLength={80} autoFocus className={`${field} w-56`} />
      <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} aria-label={t('category')} className={field}>
        <option value="">{t('uncategorised')}</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <button disabled={busy} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{t('create')}</button>
      <button type="button" onClick={() => { setOpen(false); setError(null) }} className="text-sm text-gray-500 hover:text-gray-900">{t('cancel')}</button>
      {error && <p role="alert" className="w-full text-sm text-red-600">{error}</p>}
    </form>
  )
}
