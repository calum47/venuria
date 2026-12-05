'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { DbRsvpDay } from '@/types/db'
import { addRsvpDay, deleteRsvpDay, reorderRsvpDays, translateRsvpText, updateRsvpDay } from '@/lib/supabase/rsvpQueries'
import { errMsg } from '@/lib/errMsg'

const input = 'rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm text-gray-900'
const btn = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'

/**
 * The events guests answer the RSVP for (migration 107), e.g. Welcome event, Wedding, Brunch. Each change saves at once.
 * The main event is the existing answer (with "maybe") and cannot be removed; the others are a Yes / No.
 * With only the main event the form asks one question, as before.
 */
export default function RsvpDaysEditor({ projectId, initial, readOnly }: { projectId: string; initial: DbRsvpDay[]; readOnly: boolean }) {
  const t = useTranslations('Rsvp')
  const tg = useTranslations('Guests')
  const [days, setDays] = useState<DbRsvpDay[]>([...initial].sort((a, b) => a.position - b.position))
  const [names, setNames] = useState<Record<string, string>>(() => Object.fromEntries(initial.map((d) => [d.id, d.name])))
  const [newName, setNewName] = useState('')
  const [newDate, setNewDate] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hasExtras = days.some((d) => !d.is_main)

  const run = async (fn: () => Promise<void>, translate = false) => {
    setError(null)
    setBusy(true)
    try {
      await fn()
      if (translate) {
        const tr = await translateRsvpText(projectId)
        if (tr === 'failed') setError(t('translateFailed'))
      }
    } catch (e) {
      setError(errMsg(e, tg('somethingWrong')))
    } finally {
      setBusy(false)
    }
  }

  const replace = (d: DbRsvpDay) => setDays((prev) => prev.map((x) => (x.id === d.id ? d : x)))

  const add = () =>
    run(async () => {
      const next = await addRsvpDay(projectId, days, { name: newName, event_date: newDate || null }, t('mainEventDefault'))
      setDays(next)
      setNames(Object.fromEntries(next.map((d) => [d.id, names[d.id] ?? d.name])))
      setNewName('')
      setNewDate('')
    }, true)

  const rename = (d: DbRsvpDay) => {
    const v = (names[d.id] ?? '').trim()
    if (!v) return setNames((n) => ({ ...n, [d.id]: d.name }))
    if (v === d.name) return
    void run(async () => replace(await updateRsvpDay(d.id, { name: v })), true)
  }

  const move = (i: number, dir: -1 | 1) =>
    run(async () => {
      const next = [...days]
      ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
      setDays(await reorderRsvpDays(next))
    })

  const remove = (id: string) =>
    run(async () => {
      await deleteRsvpDay(id)
      setDays((prev) => prev.filter((d) => d.id !== id))
      setConfirmId(null)
    })

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-gray-900">{t('daysTitle')}</p>
      {hasExtras && (
        <ul className="space-y-1.5">
          {days.map((d, i) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2">
              <input
                value={names[d.id] ?? d.name}
                onChange={(e) => setNames((n) => ({ ...n, [d.id]: e.target.value }))}
                onBlur={() => rename(d)}
                maxLength={60}
                disabled={readOnly || busy}
                aria-label={t('dayName')}
                className={input + ' min-w-0 flex-1'}
              />
              <input
                type="date"
                value={d.event_date ?? ''}
                onChange={(e) => run(async () => replace(await updateRsvpDay(d.id, { event_date: e.target.value || null })))}
                disabled={readOnly || busy}
                aria-label={t('dayDate')}
                className={input}
              />
              <span className="w-24 text-[11px] text-gray-400">{d.is_main ? t('dayMainHint') : t('dayYesNoHint')}</span>
              {!readOnly && (
                <span className="flex items-center gap-1">
                  <button type="button" aria-label={t('moveUp', { name: d.name })} disabled={busy || i === 0} onClick={() => move(i, -1)} className="rounded px-1 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-25">↑</button>
                  <button type="button" aria-label={t('moveDown', { name: d.name })} disabled={busy || i === days.length - 1} onClick={() => move(i, 1)} className="rounded px-1 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-25">↓</button>
                  {!d.is_main && confirmId !== d.id && (
                    <button type="button" onClick={() => setConfirmId(d.id)} disabled={busy} className="px-1 text-xs text-gray-400 hover:text-red-600">{t('dayRemove')}</button>
                  )}
                  {confirmId === d.id && (
                    <>
                      <button type="button" onClick={() => remove(d.id)} disabled={busy} className="px-1 text-xs font-medium text-red-700 hover:underline">{t('dayRemoveConfirm')}</button>
                      <button type="button" onClick={() => setConfirmId(null)} className="px-1 text-xs text-gray-500 hover:underline">{t('cancel')}</button>
                    </>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && days.length < 8 && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (newName.trim()) void add()
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} placeholder={t('dayNamePlaceholder')} aria-label={t('dayName')} className={input + ' min-w-0 flex-1'} />
          <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} aria-label={t('dayDate')} className={input} />
          <button type="submit" disabled={busy || !newName.trim()} className={btn}>+ {hasExtras ? t('dayAdd') : t('dayAddFirst')}</button>
        </form>
      )}
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">{error}</p>}
    </div>
  )
}
