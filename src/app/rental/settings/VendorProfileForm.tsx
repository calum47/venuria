'use client'

import { useState, useTransition } from 'react'
import { useTranslations } from 'next-intl'
import { saveVendorProfile } from './actions'

type Handle = { handle: string; main: boolean }
type Initial = { contactName: string; phone: string; email: string; website: string; instagrams: Handle[] }

export default function VendorProfileForm({ initial }: { initial: Initial }) {
  const t = useTranslations('VendorSettings')
  const tc = useTranslations('Common')
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [handles, setHandles] = useState<Handle[]>(initial.instagrams.length ? initial.instagrams : [{ handle: '', main: true }])
  const setMain = (i: number) => setHandles((hs) => hs.map((h, j) => ({ ...h, main: j === i })))
  const setHandle = (i: number, v: string) => setHandles((hs) => hs.map((h, j) => (j === i ? { ...h, handle: v } : h)))
  const remove = (i: number) =>
    setHandles((hs) => {
      const next = hs.filter((_, j) => j !== i)
      if (next.length > 0 && !next.some((h) => h.main)) next[0] = { ...next[0], main: true }
      return next
    })
  const field = 'w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-brand-400 focus:outline-none'

  const submit = (fd: FormData) => {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const result = await saveVendorProfile(fd)
      if (result.error) setError(result.error)
      else setSaved(true)
    })
  }

  return (
    <form action={submit} className="space-y-5 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-gray-500">
          {t('contactName')}
          <input name="contactName" defaultValue={initial.contactName} maxLength={120} className={field} />
        </label>
        <label className="space-y-1 text-xs text-gray-500">
          {t('phone')}
          <input name="phone" defaultValue={initial.phone} maxLength={40} inputMode="tel" className={field} />
        </label>
        <label className="space-y-1 text-xs text-gray-500">
          {t('email')}
          <input name="email" type="email" defaultValue={initial.email} maxLength={120} className={field} />
        </label>
        <label className="space-y-1 text-xs text-gray-500 sm:col-span-3">
          {t('website')}
          <input name="website" type="text" inputMode="url" defaultValue={initial.website} maxLength={300} placeholder="https://" className={field} />
        </label>
      </div>
      <fieldset className="space-y-2">
        <legend className="text-[11px] font-medium uppercase tracking-wide text-gray-400" title={t('mainInstagramHelp')}>{t('instagram')}</legend>
        {handles.map((h, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <span className="text-sm text-gray-400">@</span>
            <input
              value={h.handle}
              onChange={(e) => setHandle(i, e.target.value.replace(/^@+/, ''))}
              maxLength={60}
              aria-label={t('instagram')}
              className={`${field} min-w-0 flex-1`}
            />
            <button
              type="button"
              aria-pressed={h.main}
              onClick={() => setMain(i)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs ${h.main ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`}
            >
              {h.main && '✓ '}{t('mainInstagram')}
            </button>
            <button type="button" onClick={() => remove(i)} aria-label={t('removeInstagram')} className="shrink-0 rounded-full px-2 py-1 text-gray-400 hover:bg-gray-100 hover:text-red-600">×</button>
          </div>
        ))}
        {handles.length < 10 && (
          <button type="button" onClick={() => setHandles((hs) => [...hs, { handle: '', main: hs.length === 0 }])} className="rounded-full border border-dashed border-gray-300 px-3 py-1 text-xs text-gray-600 hover:bg-gray-50">
            {t('addInstagram')}
          </button>
        )}
        <p className="text-[11px] text-gray-400">{t('mainInstagramHelp')}</p>
        <input type="hidden" name="instagrams" value={JSON.stringify(handles)} />
      </fieldset>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40">
          {pending ? tc('saving') : t('save')}
        </button>
        {saved && <p role="status" className="text-sm text-green-700">{t('saved')}</p>}
      </div>
    </form>
  )
}
