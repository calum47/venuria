'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { updateVendor } from '@/lib/supabase/timetableQueries'
import type { DbTeamVendor } from '@/types/db'

const COLOURS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6', '#ef4444', '#84cc16']
/** Only http(s) links become clickable. */
const safeHref = (url: string | null) => (url && /^https?:\/\//i.test(url) ? url : undefined)
const field = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900'

/** Contact card: read view with an Edit button; editing covers name, category, colour and every contact field. */
export default function VendorContact({
  vendor,
  categories,
  startEditing,
  selfHref,
}: {
  vendor: DbTeamVendor
  categories: { id: string; name: string }[]
  /** A vendor just created opens straight in edit mode. */
  startEditing: boolean
  /** Where this vendor is shown; saving returns here without "?new=1". */
  selfHref: string
}) {
  const t = useTranslations('VendorLibrary')
  const router = useRouter()
  // A Venuria vendor account owns its own details.
  const locked = !!vendor.rental_company_id
  const [editing, setEditing] = useState(startEditing && !locked)
  const [form, setForm] = useState({
    name: vendor.name,
    colour: vendor.colour,
    category_id: vendor.category_id ?? '',
    contact_name: vendor.contact_name ?? '',
    phone: vendor.phone ?? '',
    email: vendor.email ?? '',
    instagram: vendor.instagram ?? '',
    website: vendor.website ?? '',
    notes: vendor.notes ?? '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const orNull = (s: string) => (s.trim() ? s.trim() : null)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) return setError(t('nameRequired'))
    setBusy(true)
    setError(null)
    try {
      await updateVendor(vendor.id, {
        name: form.name,
        colour: form.colour,
        category_id: form.category_id || null,
        contact_name: orNull(form.contact_name),
        phone: orNull(form.phone),
        email: orNull(form.email),
        instagram: orNull(form.instagram),
        website: orNull(form.website),
        notes: orNull(form.notes),
      })
      setEditing(false)
      router.replace(selfHref, { scroll: false })
      router.refresh()
    } catch (err) {
      const code = typeof err === 'object' && err && 'code' in err ? (err as { code?: string }).code : undefined
      setError(code === '23505' ? t('alreadyExists') : t('couldNotSave'))
    } finally {
      setBusy(false)
    }
  }

  const rows: [string, string | null, string?][] = [
    [t('contactName'), vendor.contact_name],
    [t('phone'), vendor.phone, vendor.phone ? `tel:${vendor.phone.replace(/\s+/g, '')}` : undefined],
    [t('email'), vendor.email, vendor.email ? `mailto:${vendor.email}` : undefined],
    [t('instagram'), vendor.instagram, vendor.instagram ? `https://instagram.com/${vendor.instagram.replace(/^@/, '')}` : undefined],
    [t('website'), vendor.website?.replace(/^https?:\/\//i, '').replace(/\/$/, '') ?? null, safeHref(vendor.website)],
    [t('notes'), vendor.notes],
  ]
  const empty = rows.every(([, v]) => !v)

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold text-gray-900">{t('contact')}</h2>
        {!editing && !locked && (
          <button type="button" onClick={() => setEditing(true)} className="rounded-full border border-gray-200 px-3 py-1 text-sm text-gray-700 hover:bg-gray-50">
            {t('edit')}
          </button>
        )}
      </div>

      {editing ? (
        <form onSubmit={save} className="mt-3 space-y-3">
          <label className="block text-xs text-gray-500">
            {t('vendorName')}
            <input value={form.name} onChange={set('name')} maxLength={80} required className={`${field} mt-1`} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-gray-500">
              {t('category')}
              <select value={form.category_id} onChange={set('category_id')} className={`${field} mt-1`}>
                <option value="">{t('uncategorised')}</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <div className="text-xs text-gray-500">
              {t('colour')}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[...new Set([form.colour, ...COLOURS])].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, colour: c }))}
                    aria-label={c}
                    aria-pressed={form.colour === c}
                    className={`h-6 w-6 rounded-full ${form.colour === c ? 'ring-2 ring-gray-900 ring-offset-2' : ''}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
            <label className="block text-xs text-gray-500">
              {t('contactName')}
              <input value={form.contact_name} onChange={set('contact_name')} maxLength={120} className={`${field} mt-1`} />
            </label>
            <label className="block text-xs text-gray-500">
              {t('phone')}
              <input type="tel" value={form.phone} onChange={set('phone')} maxLength={40} className={`${field} mt-1`} />
            </label>
            <label className="block text-xs text-gray-500">
              {t('email')}
              <input type="email" value={form.email} onChange={set('email')} maxLength={160} className={`${field} mt-1`} />
            </label>
            <label className="block text-xs text-gray-500">
              {t('instagram')}
              <input value={form.instagram} onChange={set('instagram')} maxLength={80} placeholder="@" className={`${field} mt-1`} />
            </label>
            <label className="block text-xs text-gray-500 sm:col-span-2">
              {t('website')}
              <input inputMode="url" value={form.website} onChange={set('website')} maxLength={300} placeholder="https://" className={`${field} mt-1`} />
            </label>
          </div>
          <label className="block text-xs text-gray-500">
            {t('notes')}
            <textarea value={form.notes} onChange={set('notes')} rows={3} maxLength={2000} className={`${field} mt-1`} />
          </label>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button disabled={busy} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{t('save')}</button>
            <button type="button" onClick={() => { setEditing(false); setError(null) }} className="px-2 text-sm text-gray-500 hover:text-gray-900">{t('cancel')}</button>
          </div>
        </form>
      ) : (
        <>
          {locked && <p className="mt-1 text-xs text-gray-400">{t('fromAccount')}</p>}
          {empty ? (
            locked ? (
              <p className="mt-3 text-sm text-gray-400">{t('noContact')}</p>
            ) : (
              <button type="button" onClick={() => setEditing(true)} className="mt-3 text-sm text-brand-700 hover:underline">+ {t('addContact')}</button>
            )
          ) : (
            <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {rows.filter(([, v]) => v).map(([k, v, href]) => (
                <div key={k} className={k === t('notes') ? 'sm:col-span-2' : ''}>
                  <dt className="text-xs text-gray-400">{k}</dt>
                  <dd className="whitespace-pre-line break-words text-gray-800">
                    {href ? <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="hover:text-brand-700 hover:underline">{v}</a> : v}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </>
      )}
    </section>
  )
}
