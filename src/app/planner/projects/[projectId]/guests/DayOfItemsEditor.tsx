'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import type { DbProjectDay, DbTimetableBlock } from '@/types/db'
import type { Locale } from '@/i18n/config'
import { INTL_TAG } from '@/i18n/config'
import { clockLabel, overlapping } from '@/lib/dayOf'
import { saveGuestItems, translateRsvpText } from '@/lib/supabase/rsvpQueries'

const input = 'rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm text-gray-900'

type Draft = { visible: boolean; title: string }

function shortDate(iso: string, locale: Locale) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(INTL_TAG[locale], { weekday: 'short', day: 'numeric', month: 'short' })
}

/**
 * The timetable items guests see on the RSVP link on the day (ticked "Wedding guests" in the Timetable), and how they are
 * called there. Titles changed here are for guests only: the Timetable keeps its own. Unticking here removes one.
 */
export default function DayOfItemsEditor({
  projectId,
  days,
  blocks,
  onBlocks,
  readOnly,
}: {
  projectId: string
  days: DbProjectDay[]
  blocks: DbTimetableBlock[]
  onBlocks: (b: DbTimetableBlock[]) => void
  readOnly: boolean
}) {
  const t = useTranslations('DayOf')
  const locale = useLocale() as Locale
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [busy, setBusy] = useState(false)
  const [editingTitle, setEditingTitle] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const sortedDays = useMemo(() => [...days].sort((a, b) => (a.day_date ?? '9999').localeCompare(b.day_date ?? '9999') || a.position - b.position), [days])
  const draftOf = (b: DbTimetableBlock): Draft => drafts[b.id] ?? { visible: b.guest_visible, title: b.guest_title ?? '' }
  const dirtyIds = blocks.filter((b) => {
    const d = drafts[b.id]
    return d && (d.visible !== b.guest_visible || (d.title.trim() || null) !== (b.guest_title ?? null))
  })

  const setDraft = (b: DbTimetableBlock, patch: Partial<Draft>) => {
    setSaved(false)
    setError(null)
    const next = { ...draftOf(b), ...patch }
    if (patch.visible && !b.is_transport) {
      // Ticking an item that overlaps one already ticked on the same day is refused, naming the other item.
      const clash = blocks.find((o) => o.id !== b.id && o.day_id === b.day_id && draftOf(o).visible && !o.is_transport && o.start_min < b.end_min && b.start_min < o.end_min)
      if (clash) {
        setError(t('overlapRefused', { a: b.title, b: clash.title, range: `${clockLabel(clash.start_min)}–${clockLabel(clash.end_min)}` }))
        return
      }
    }
    setDrafts((d) => ({ ...d, [b.id]: next }))
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const updated = await saveGuestItems(dirtyIds.map((b) => ({ id: b.id, guest_visible: draftOf(b).visible, guest_title: draftOf(b).title })))
      const byId = new Map(updated.map((u) => [u.id, u]))
      onBlocks(blocks.map((b) => byId.get(b.id) ?? b))
      setDrafts({})
      setSaved(true)
      const tr = await translateRsvpText(projectId)
      if (tr !== 'ok') setError(tr === 'not_configured' ? t('translateNotConfigured') : t('translateFailed'))
    } catch (e) {
      setError(e instanceof Error ? e.message : t('somethingWrong'))
    } finally {
      setBusy(false)
    }
  }

  if (days.length === 0) return <p className="text-xs text-gray-500">{t('noTimetable')}</p>

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      {sortedDays.map((day) => {
        // Only what was ticked for guests (as saved): an item unticked here stays listed until saved, so it can be ticked back.
        const dayBlocks = blocks.filter((b) => b.day_id === day.id && (b.guest_visible || drafts[b.id])).sort((a, b) => a.start_min - b.start_min || a.end_min - b.end_min)
        // Ticked items that overlap after later timetable edits.
        const clashes = overlapping(dayBlocks.filter((b) => b.guest_visible))
        return (
          <div key={day.id} className="space-y-1.5">
            <p className="text-xs font-medium text-gray-700">
              {day.label}
              {day.day_date ? ` · ${shortDate(day.day_date, locale)}` : ''}
              {!day.day_date && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-normal text-amber-800">{t('dayNoDate')}</span>}
            </p>
            {dayBlocks.length === 0 ? (
              <p className="text-xs text-gray-400">
                {t('dayNoGuestItems')}{' '}
                <Link href={`/planner/projects/${projectId}/timetable`} className="text-brand-700 underline underline-offset-2">{t('openTimetable')}</Link>
              </p>
            ) : (
              <ul className="space-y-1">
                {dayBlocks.map((b) => {
                  const d = draftOf(b)
                  return (
                    <li key={b.id} className={`flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1.5 ${d.visible ? 'border-brand-200 bg-brand-50/50' : 'border-gray-100 bg-white'}`}>
                      <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-gray-800">
                        <input type="checkbox" checked={d.visible} disabled={readOnly} onChange={(e) => setDraft(b, { visible: e.target.checked })} />
                        <span className="w-28 shrink-0 tabular-nums text-xs text-gray-500">{clockLabel(b.start_min)}–{clockLabel(b.end_min)}{b.start_min >= 1440 ? ' +1' : ''}</span>
                        <span className="truncate">{b.title}</span>
                        {b.is_transport && <span className="shrink-0 rounded-full bg-gray-100 px-1.5 py-px text-[10px] text-gray-600">{t('transportTag')}</span>}
                      </label>
                      {d.visible && (editingTitle === b.id ? (
                        <input
                          value={d.title}
                          onChange={(e) => setDraft(b, { title: e.target.value })}
                          onBlur={() => setEditingTitle(null)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
                          autoFocus
                          maxLength={120}
                          placeholder={b.title}
                          aria-label={t('guestTitleAria', { title: b.title })}
                          className={input + ' w-full sm:w-64'}
                        />
                      ) : (
                        // The guest title is only shown when it differs from the Timetable's; the pencil edits it.
                        <span className="flex min-w-0 items-center gap-1.5 text-xs">
                          {d.title.trim() && d.title.trim() !== b.title && (
                            <span className="truncate text-brand-800" title={t('guestTitleDiffers')}>
                              <span className="text-gray-400">{t('guestsSee')}</span> {d.title.trim()}
                            </span>
                          )}
                          {!readOnly && (
                            <button type="button" onClick={() => setEditingTitle(b.id)} aria-label={t('guestTitleAria', { title: b.title })} title={t('renameForGuests')} className="shrink-0 rounded-md px-1.5 py-0.5 text-gray-400 hover:bg-white hover:text-gray-800">
                              ✎
                            </button>
                          )}
                        </span>
                      ))}
                      {clashes.has(b.id) && <span className="w-full text-[11px] text-amber-700">{t('overlapNow')}</span>}
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )
      })}
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={save} disabled={busy || dirtyIds.length === 0} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">
            {busy ? t('saving') : t('saveItems')}
          </button>
          {dirtyIds.length > 0 && <span className="text-xs text-amber-700">{t('unsaved')}</span>}
          {saved && dirtyIds.length === 0 && <span className="text-xs text-gray-500">{t('saved')}</span>}
        </div>
      )}
    </div>
  )
}
