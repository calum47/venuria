'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import type { DbStaff, DbTeamVendor } from '@/types/db'
import { createStaff, deleteStaff, updateStaff, type StaffPatch } from '@/lib/supabase/guestQueries'

const field = 'w-full rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm text-gray-900 focus:border-brand-500 focus:outline-none disabled:bg-gray-50'
const btn = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const btnPrimary = 'rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50'

function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : fallback
}

/**
 * Guest List > Staff: the people vendors bring (photographer's assistant, band crew…), grouped by vendor.
 * They are counted for the caterer with their dietary needs (Diet count tab). No table or seat for now.
 */
export default function StaffPanel({ projectId, initialStaff, vendors, readOnly }: { projectId: string; initialStaff: DbStaff[]; vendors: DbTeamVendor[]; readOnly: boolean }) {
  const t = useTranslations('Guests')
  const tip = useTranslations('Tips')
  const [staff, setStaff] = useState<DbStaff[]>(initialStaff)
  const [name, setName] = useState('')
  const [vendorId, setVendorId] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const groups = useMemo(() => {
    const out: { key: string; title: string; rows: DbStaff[] }[] = []
    for (const v of vendors) {
      const rows = staff.filter((s) => s.vendor_id === v.id)
      if (rows.length) out.push({ key: v.id, title: v.name, rows })
    }
    const none = staff.filter((s) => !s.vendor_id || !vendors.some((v) => v.id === s.vendor_id))
    if (none.length) out.push({ key: 'none', title: t('noVendor'), rows: none })
    return out
  }, [staff, vendors, t])

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setError(null)
    setBusy(true)
    try {
      const created = await createStaff(projectId, name, vendorId || null)
      setStaff((prev) => [...prev, created])
      setName('')
    } catch (err) {
      setError(errMsg(err, t('somethingWrong')))
    } finally {
      setBusy(false)
    }
  }

  const patch = async (id: string, p: StaffPatch) => {
    setError(null)
    try {
      const saved = await updateStaff(id, p)
      setStaff((prev) => prev.map((x) => (x.id === id ? saved : x)))
    } catch (err) {
      setError(errMsg(err, t('somethingWrong')))
    }
  }

  const remove = async (id: string) => {
    setError(null)
    try {
      await deleteStaff(id)
      setStaff((prev) => prev.filter((x) => x.id !== id))
    } catch (err) {
      setError(errMsg(err, t('somethingWrong')))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="flex items-center gap-2 text-sm text-gray-600">{t('staffCount', { count: staff.length })}<InfoTip text={tip('guestsStaff')} /></p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {!readOnly && (
        <form onSubmit={add} className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={t('staffName')} aria-label={t('staffName')} className={field + ' min-w-[12rem] flex-1'} />
          <select value={vendorId} onChange={(e) => setVendorId(e.target.value)} aria-label={t('staffVendor')} className={field + ' !w-auto min-w-[10rem]'}>
            <option value="">{t('noVendor')}</option>
            {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
          <button type="submit" disabled={busy || !name.trim()} className={btnPrimary}>{t('add')}</button>
        </form>
      )}

      {groups.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-8 text-center text-sm text-gray-500">{t('noStaff')}</p>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="rounded-2xl border border-gray-200 bg-white shadow-sm">
            <h3 className="flex items-baseline justify-between border-b border-gray-100 px-4 py-2.5 font-serif text-lg text-gray-900">
              {g.title}
              <span className="font-sans text-xs tabular-nums text-gray-400">{g.rows.length}</span>
            </h3>
            <ul className="divide-y divide-gray-100">
              {g.rows.map((s) => (
                <StaffRow key={s.id} row={s} vendors={vendors} readOnly={readOnly} onPatch={(p) => patch(s.id, p)} onRemove={() => remove(s.id)} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}

function StaffRow({ row, vendors, readOnly, onPatch, onRemove }: { row: DbStaff; vendors: DbTeamVendor[]; readOnly: boolean; onPatch: (p: StaffPatch) => void; onRemove: () => void }) {
  const t = useTranslations('Guests')
  const [name, setName] = useState(row.name)
  const [notes, setNotes] = useState(row.notes ?? '')
  const [dietary, setDietary] = useState(row.dietary ?? '')
  const [confirming, setConfirming] = useState(false)
  return (
    <li className="grid items-center gap-2 px-4 py-2 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto_auto]">
      <input value={name} disabled={readOnly} maxLength={120} aria-label={t('staffName')} onChange={(e) => setName(e.target.value)}
        onBlur={() => (name.trim() && name.trim() !== row.name ? onPatch({ name: name.trim() }) : setName(row.name))} className={field} />
      <input value={notes} disabled={readOnly} maxLength={300} placeholder={t('staffRole')} aria-label={t('staffRole')} onChange={(e) => setNotes(e.target.value)}
        onBlur={() => notes.trim() !== (row.notes ?? '') && onPatch({ notes: notes.trim() || null })} className={field} />
      <input value={dietary} disabled={readOnly} maxLength={500} placeholder={t('dietaryNeeds')} aria-label={t('dietaryNeeds')} onChange={(e) => setDietary(e.target.value)}
        onBlur={() => dietary.trim() !== (row.dietary ?? '') && onPatch({ dietary: dietary.trim() || null })} className={field} />
      <select value={row.vendor_id ?? ''} disabled={readOnly} aria-label={t('staffVendor')} onChange={(e) => onPatch({ vendor_id: e.target.value || null })} className={field + ' !w-auto'}>
        <option value="">{t('noVendor')}</option>
        {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
      </select>
      {!readOnly && (confirming ? (
        <span className="flex gap-1.5">
          <button type="button" onClick={onRemove} className="rounded-lg bg-red-600 px-2.5 py-1 text-xs text-white hover:bg-red-700">{t('yesDelete')}</button>
          <button type="button" onClick={() => setConfirming(false)} className={btn}>{t('keep')}</button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} aria-label={t('remove')} className="rounded px-1.5 text-gray-300 hover:text-red-600">×</button>
      ))}
    </li>
  )
}
