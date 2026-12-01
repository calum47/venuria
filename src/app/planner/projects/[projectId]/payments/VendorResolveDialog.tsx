'use client'

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { DbTeamCategory, DbTeamVendor } from '@/types/db'
import { createVendor } from '@/lib/supabase/timetableQueries'
import { btn, btnPrimary, errMsg, input } from './documentUi'

export type VendorRef = { id: string; name: string }

/** Same rule as the database (lower(btrim(name))), so a match here is a match there. */
export const vendorKey = (name: string) => name.trim().toLowerCase()

type Choice = { mode: 'new'; categoryId: string } | { mode: 'existing'; vendorId: string }

/**
 * Every payment needs a vendor from the team list (decided 1 Dec 2026). For each typed name that is
 * not on the list, the planner either adds it as a new vendor (with a category) or says which
 * existing vendor it is. Resolves with typed-name key → vendor, or null when cancelled.
 */
export default function VendorResolveDialog({
  teamId,
  names,
  vendors,
  categories,
  onCreated,
  onDone,
}: {
  teamId: string
  names: string[]
  vendors: DbTeamVendor[]
  categories: DbTeamCategory[]
  onCreated: (v: DbTeamVendor) => void
  onDone: (result: Map<string, VendorRef> | null) => void
}) {
  const t = useTranslations('Pay')
  const [choices, setChoices] = useState<Record<string, Choice>>(() =>
    Object.fromEntries(names.map((n) => [n, { mode: 'new', categoryId: '' } as Choice])),
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Vendors already created by an earlier attempt that failed half-way: reused, never created twice.
  const created = useRef(new Map<string, VendorRef>())

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onDone(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onDone])

  const set = (name: string, c: Choice) => setChoices((cur) => ({ ...cur, [name]: c }))

  const confirm = async () => {
    setError(null)
    for (const n of names) {
      const c = choices[n]
      if (c.mode === 'new' && !c.categoryId) return setError(t('vendorResolveNeedCategory', { name: n }))
      if (c.mode === 'existing' && !c.vendorId) return setError(t('vendorResolveNeedVendor', { name: n }))
    }
    setBusy(true)
    try {
      const result = new Map<string, VendorRef>()
      for (const n of names) {
        const c = choices[n]
        if (c.mode === 'existing') {
          const v = vendors.find((x) => x.id === c.vendorId)!
          result.set(vendorKey(n), { id: v.id, name: v.name })
        } else {
          let ref = created.current.get(vendorKey(n))
          if (!ref) {
            const v = await createVendor(teamId, {
              name: n.trim(), colour: '#6366f1', contact_name: null, phone: null, email: null, instagram: null, notes: null, category_id: c.categoryId,
            })
            onCreated(v)
            ref = { id: v.id, name: v.name }
            created.current.set(vendorKey(n), ref)
          }
          result.set(vendorKey(n), ref)
        }
      }
      onDone(result)
    } catch (e) {
      setError(errMsg(e, t('somethingWrong')))
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={() => !busy && onDone(null)}>
      <div role="dialog" aria-label={t('vendorResolveTitle')} className="max-h-[85vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-medium text-gray-900">{t('vendorResolveTitle')}</h2>
        <p className="text-xs text-gray-500">{t('vendorResolveIntro')}</p>
        <ul className="space-y-3">
          {names.map((n) => {
            const c = choices[n]
            return (
              <li key={n} className="space-y-2 rounded-lg border border-gray-200 p-3 text-sm">
                <p className="font-medium text-gray-900">«{n.trim()}»</p>
                <label className="flex items-center gap-2">
                  <input type="radio" checked={c.mode === 'new'} onChange={() => set(n, { mode: 'new', categoryId: '' })} />
                  <span className="text-gray-700">{t('vendorResolveAddNew')}</span>
                </label>
                {c.mode === 'new' && (
                  <select value={c.categoryId} onChange={(e) => set(n, { mode: 'new', categoryId: e.target.value })} aria-label={t('vendorResolveCategory')} className={`${input} ml-6 w-[calc(100%-1.5rem)]`}>
                    <option value="">{t('vendorResolveCategory')}</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>
                )}
                <label className="flex items-center gap-2">
                  <input type="radio" checked={c.mode === 'existing'} disabled={vendors.length === 0} onChange={() => set(n, { mode: 'existing', vendorId: '' })} />
                  <span className={vendors.length === 0 ? 'text-gray-400' : 'text-gray-700'}>{t('vendorResolveExisting')}</span>
                </label>
                {c.mode === 'existing' && (
                  <select value={c.vendorId} onChange={(e) => set(n, { mode: 'existing', vendorId: e.target.value })} aria-label={t('vendorResolveExisting')} className={`${input} ml-6 w-[calc(100%-1.5rem)]`}>
                    <option value="">{t('vendorResolvePick')}</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                )}
              </li>
            )
          })}
        </ul>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={confirm} disabled={busy} className={btnPrimary}>{busy ? t('saving') : t('vendorResolveConfirm')}</button>
          <button type="button" onClick={() => onDone(null)} disabled={busy} className={btn + ' !py-1.5 !text-sm'}>{t('cancel')}</button>
        </div>
      </div>
    </div>
  )
}
