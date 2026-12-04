'use client'

import { useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { DbStockItem } from '@/types/db'
import type { Locale } from '@/i18n/config'
import {
  saveStockReservation,
  setStockReservationStatus,
  deleteStockReservation,
  markStockReservationUsed as markReservationUsed,
  type ReservationWithLines,
} from '@/lib/supabase/stockQueries'
import { formatDateNoWeekday, todayIso } from '@/lib/projectDates'
import type { FurnitureOption, ProjectOption } from './StockApp'
import { Labelled } from '@/components/Labelled'
import { cardCls, fieldCls, pillCls, primaryBtn, rowCls } from './ui'

type Props = {
  teamId: string
  items: DbStockItem[]
  furniture: FurnitureOption[]
  reservations: ReservationWithLines[]
  projects: ProjectOption[]
  canManage: boolean
  onChanged: () => void
}

type Line = { key: string; qty: string }
type Draft = { id?: string; forProject: boolean; projectId: string; clientName: string; start: string; end: string; notes: string; lines: Line[] }

const emptyDraft = (): Draft => ({ forProject: true, projectId: '', clientName: '', start: todayIso(), end: todayIso(), notes: '', lines: [{ key: '', qty: '1' }] })
// A line's picker value says what it points at: "s:<stock item id>" or "f:<catalogue item id>".
const keyOf = (l: { stock_item_id: string | null; catalog_item_id: string | null }) => (l.stock_item_id ? `s:${l.stock_item_id}` : `f:${l.catalog_item_id}`)

/**
 * Items set aside for a wedding or an outside client between two dates (migration 100). Furniture and reusable
 * products come back after the end date; consumables stay reserved until "Mark as used" turns them into Sales.
 */
export default function ReservationsTab({ teamId, items, furniture, reservations, projects, canManage, onChanged }: Props) {
  const t = useTranslations('Stock')
  const tc = useTranslations('Common')
  const locale = useLocale() as Locale
  const products = useMemo(() => items.filter((i) => !i.on_demand), [items])
  const nameOf = useMemo(() => {
    const m = new Map<string, string>()
    for (const i of items) m.set(`s:${i.id}`, i.name)
    for (const f of furniture) m.set(`f:${f.id}`, f.name)
    return m
  }, [items, furniture])
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p.label])), [projects])

  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [using, setUsing] = useState<{ id: string; qty: Record<string, string> } | null>(null)
  const today = todayIso()

  const open = reservations.filter((r) => r.status === 'reserved')
  const closed = reservations.filter((r) => r.status !== 'reserved').sort((a, b) => b.end_date.localeCompare(a.end_date)).slice(0, 30)

  const range = (a: string, b: string) => (a === b ? formatDateNoWeekday(a, locale) : `${formatDateNoWeekday(a, locale)} – ${formatDateNoWeekday(b, locale)}`)
  const labelOf = (r: ReservationWithLines) => (r.project_id ? projectById.get(r.project_id) ?? t('aWedding') : r.client_name ?? '—')

  const edit = (r: ReservationWithLines) =>
    setDraft({
      id: r.id,
      forProject: !!r.project_id,
      projectId: r.project_id ?? '',
      clientName: r.client_name ?? '',
      start: r.start_date,
      end: r.end_date,
      notes: r.notes ?? '',
      lines: r.lines.map((l) => ({ key: keyOf(l), qty: String(l.qty) })),
    })

  const save = async () => {
    if (!draft) return
    setError(null)
    if (draft.forProject && !draft.projectId) return setError(t('pickAWedding'))
    if (!draft.forProject && !draft.clientName.trim()) return setError(t('enterTheClientName'))
    if (!draft.start || !draft.end || draft.end < draft.start) return setError(t('checkTheDates'))
    const picked = draft.lines.filter((l) => l.key && Number(l.qty) > 0)
    if (picked.length === 0) return setError(t('addAtLeastOneItem'))
    if (new Set(picked.map((l) => l.key)).size !== picked.length) return setError(t('sameItemTwice'))
    const lines = picked.map((l) => ({
      stockItemId: l.key.startsWith('s:') ? l.key.slice(2) : undefined,
      catalogItemId: l.key.startsWith('f:') ? l.key.slice(2) : undefined,
      qty: Math.floor(Number(l.qty)),
    }))
    setBusy(true)
    try {
      await saveStockReservation(
        {
          teamId,
          projectId: draft.forProject ? draft.projectId : null,
          clientName: draft.forProject ? null : draft.clientName,
          startDate: draft.start,
          endDate: draft.end,
          notes: draft.notes,
          lines,
        },
        draft.id,
      )
      setDraft(null)
      onChanged()
    } catch {
      setError(t('couldNotSaveReservation'))
    } finally {
      setBusy(false)
    }
  }

  const run = async (fn: () => Promise<void>) => {
    setError(null)
    setBusy(true)
    try {
      await fn()
      onChanged()
    } catch {
      setError(t('couldNotSaveReservation'))
    } finally {
      setBusy(false)
    }
  }

  const confirmUsed = (r: ReservationWithLines) =>
    run(async () => {
      const used: Record<string, number> = {}
      for (const l of r.lines) if (l.stock_item_id) used[l.id] = Math.max(0, Math.floor(Number(using?.qty[l.id] ?? l.qty) || 0))
      await markReservationUsed(r.id, used)
      setUsing(null)
    })

  const setLine = (i: number, patch: Partial<Line>) => setDraft((d) => (d ? { ...d, lines: d.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) } : d))

  const row = (r: ReservationWithLines) => {
    const overdue = r.status === 'reserved' && r.end_date < today
    const productLines = r.lines.filter((l) => l.stock_item_id)
    return (
      <li key={r.id} className={rowCls}>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-gray-900">
            {labelOf(r)}
            {!r.project_id && <span className={`${pillCls} ml-2 bg-gray-100 text-gray-500`}>{t('outsideClient')}</span>}
            {overdue && productLines.length > 0 && <span className={`${pillCls} ml-2 bg-amber-100 text-amber-800`}>{t('toMarkAsUsed')}</span>}
            {r.status === 'used' && <span className={`${pillCls} ml-2 bg-green-50 text-green-700`}>{t('closed')}</span>}
            {r.status === 'cancelled' && <span className={`${pillCls} ml-2 bg-gray-100 text-gray-500`}>{t('cancelled')}</span>}
          </p>
          <p className="text-xs text-gray-500">{range(r.start_date, r.end_date)}</p>
          <p className="mt-0.5 text-xs text-gray-600">{r.lines.map((l) => `${l.qty} × ${nameOf.get(keyOf(l)) ?? '—'}`).join(' · ')}</p>
          {r.notes && <p className="mt-0.5 whitespace-pre-line text-xs text-gray-400">{r.notes}</p>}
          {using?.id === r.id && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              {productLines.map((l) => (
                <Labelled key={l.id} label={nameOf.get(keyOf(l)) ?? '—'}>
                  <input
                    type="number"
                    min={0}
                    value={using.qty[l.id] ?? String(l.qty)}
                    onChange={(e) => setUsing({ id: r.id, qty: { ...using.qty, [l.id]: e.target.value } })}
                    className={`${fieldCls} w-24`}
                  />
                </Labelled>
              ))}
              <button type="button" disabled={busy} onClick={() => confirmUsed(r)} className={primaryBtn}>{t('confirmUsed')}</button>
              <button type="button" onClick={() => setUsing(null)} className="px-2 text-sm text-gray-500 hover:text-gray-900">{tc('cancel')}</button>
            </div>
          )}
        </div>
        {canManage && using?.id !== r.id && (
          <div className="flex shrink-0 flex-wrap gap-1 text-xs">
            {r.status === 'reserved' && (
              <>
                <button type="button" onClick={() => edit(r)} className="rounded-full border border-gray-200 px-2.5 py-1 text-gray-700 hover:bg-gray-50">{tc('edit')}</button>
                {productLines.length > 0 ? (
                  <button type="button" onClick={() => setUsing({ id: r.id, qty: {} })} className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-brand-800 hover:bg-brand-100">{t('markAsUsed')}</button>
                ) : (
                  <button type="button" disabled={busy} onClick={() => run(() => markReservationUsed(r.id, {}))} className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-brand-800 hover:bg-brand-100">{t('markAsReturned')}</button>
                )}
                <button type="button" disabled={busy} onClick={() => run(() => setStockReservationStatus(r.id, 'cancelled'))} className="rounded-full px-2.5 py-1 text-gray-500 hover:bg-gray-100">{t('cancelReservation')}</button>
              </>
            )}
            {r.status === 'cancelled' && (
              <button type="button" disabled={busy} onClick={() => run(() => deleteStockReservation(r.id))} className="rounded-full px-2.5 py-1 text-gray-400 hover:bg-gray-100 hover:text-red-600">{tc('delete')}</button>
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {canManage && !draft && (
        <button type="button" onClick={() => setDraft(emptyDraft())} className={primaryBtn}>+ {t('newReservation')}</button>
      )}

      {draft && (
        <div className={`${cardCls} space-y-3 p-4`}>
          <div className="flex flex-wrap gap-1">
            {[true, false].map((p) => (
              <button
                key={String(p)}
                type="button"
                aria-pressed={draft.forProject === p}
                onClick={() => setDraft({ ...draft, forProject: p })}
                className={`rounded-full border px-3 py-1 text-xs ${draft.forProject === p ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
              >
                {p ? t('forAWedding') : t('forAnOutsideClient')}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            {draft.forProject ? (
              <Labelled label={t('wedding')} className="sm:col-span-2">
                <select value={draft.projectId} onChange={(e) => setDraft({ ...draft, projectId: e.target.value })} className={`${fieldCls} w-full`}>
                  <option value="">—</option>
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </Labelled>
            ) : (
              <Labelled label={t('clientName')} className="sm:col-span-2">
                <input value={draft.clientName} maxLength={120} onChange={(e) => setDraft({ ...draft, clientName: e.target.value })} className={`${fieldCls} w-full`} />
              </Labelled>
            )}
            <Labelled label={t('fromDate')}>
              <input type="date" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value, end: draft.end < e.target.value ? e.target.value : draft.end })} className={`${fieldCls} w-full`} />
            </Labelled>
            <Labelled label={t('untilDate')}>
              <input type="date" value={draft.end} min={draft.start} onChange={(e) => setDraft({ ...draft, end: e.target.value })} className={`${fieldCls} w-full`} />
            </Labelled>
          </div>
          <div className="space-y-2">
            {draft.lines.map((l, i) => (
              <div key={i} className="flex items-center gap-2">
                <select value={l.key} onChange={(e) => setLine(i, { key: e.target.value })} aria-label={t('item')} className={`${fieldCls} min-w-0 flex-1`}>
                  <option value="">{t('item')}…</option>
                  {products.length > 0 && (
                    <optgroup label={t('products')}>
                      {products.map((p) => <option key={p.id} value={`s:${p.id}`}>{p.name}</option>)}
                    </optgroup>
                  )}
                  {furniture.length > 0 && (
                    <optgroup label={t('furniture')}>
                      {furniture.map((f) => <option key={f.id} value={`f:${f.id}`}>{f.name}</option>)}
                    </optgroup>
                  )}
                </select>
                <input type="number" min={1} value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} aria-label={t('quantity')} className={`${fieldCls} w-20`} />
                <button type="button" onClick={() => setDraft({ ...draft, lines: draft.lines.filter((_, j) => j !== i) })} aria-label={tc('remove')} className="rounded-full px-2 py-1 text-gray-400 hover:bg-gray-100 hover:text-red-600">×</button>
              </div>
            ))}
            <button type="button" onClick={() => setDraft({ ...draft, lines: [...draft.lines, { key: '', qty: '1' }] })} className="rounded-full border border-dashed border-gray-300 px-3 py-1 text-xs text-gray-600 hover:bg-gray-50">
              + {t('addItem')}
            </button>
          </div>
          <Labelled label={t('notes')}>
            <textarea value={draft.notes} maxLength={2000} rows={2} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} className={`${fieldCls} w-full`} />
          </Labelled>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={save} className={primaryBtn}>{busy ? tc('saving') : tc('save')}</button>
            <button type="button" onClick={() => { setDraft(null); setError(null) }} className="px-2 text-sm text-gray-500 hover:text-gray-900">{tc('cancel')}</button>
          </div>
        </div>
      )}

      {open.length === 0 && !draft ? (
        <p className="text-sm text-gray-400">{t('noReservations')}</p>
      ) : (
        open.length > 0 && <ul className={`${cardCls} divide-y divide-gray-100`}>{open.map(row)}</ul>
      )}

      {closed.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer select-none text-xs text-gray-500 hover:text-gray-800">{t('closedReservations', { count: closed.length })}</summary>
          <ul className={`${cardCls} mt-2 divide-y divide-gray-100`}>{closed.map(row)}</ul>
        </details>
      )}
    </div>
  )
}
