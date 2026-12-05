'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { normalizeName } from '@/lib/rsvp'
import { addGuest, removeGuest, renameRsvpDay, setDayInvite, setLinkSent } from '../actions'
import { dayCounts, isInvited, type DayAnswerMap, type ExclusionMap } from '@/lib/rsvpDays'

/** Migration 107: an event guests answer for. Empty list = one question only (no per-event answers). */
export type CoupleDay = { id: string; name: string; isMain: boolean }

export type CoupleGuest = {
  id: string
  name: string
  age_group: string
  rsvp_status: 'attending' | 'declined' | 'maybe' | null
  rsvp_at: string | null
  invitation_status: string | null
  link_sent_at: string | null
}

const input = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none'
const AGES = ['adult', 'teen', 'child', 'baby'] as const
const FILTERS = ['all', 'attending', 'maybe', 'declined', 'pending', 'notSent'] as const
type Filter = (typeof FILTERS)[number]

/** One status per guest: "Not invited" wins over the RSVP answer. */
function statusOf(g: CoupleGuest): 'attending' | 'maybe' | 'declined' | 'pending' | 'rejected' {
  if (g.invitation_status === 'rejected') return 'rejected'
  return g.rsvp_status ?? 'pending'
}

const PILL: Record<ReturnType<typeof statusOf>, string> = {
  attending: 'bg-brand-100 text-brand-800',
  maybe: 'bg-amber-50 text-amber-800',
  declined: 'bg-gray-100 text-gray-600',
  pending: 'bg-white text-gray-500 ring-1 ring-inset ring-gray-200',
  rejected: 'bg-gray-100 text-gray-400 line-through',
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export default function CoupleGuests({ initial, days: initialDays, answers: initialAnswers, notInvited }: { initial: CoupleGuest[]; days: CoupleDay[]; answers: DayAnswerMap; notInvited: Record<string, string[]> }) {
  const [answers, setAnswers] = useState(initialAnswers)
  // Migration 108: guest id → extra events they are not invited to.
  const [exclusions, setExclusions] = useState<ExclusionMap>(() => Object.fromEntries(Object.entries(notInvited).map(([k, v]) => [k, new Set(v)])))
  const t = useTranslations('CoupleArea')
  const [guests, setGuests] = useState(initial)
  const [days, setDays] = useState(initialDays)
  const [dayNames, setDayNames] = useState<Record<string, string>>(() => Object.fromEntries(initialDays.map((d) => [d.id, d.name])))
  const extras = days.filter((d) => !d.isMain)
  const [name, setName] = useState('')
  const [age, setAge] = useState<string>('adult')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)

  // Counts leave out people the couple turned down, the same as Home.
  const counted = guests.filter((g) => g.invitation_status !== 'rejected')
  const counts: Record<Filter, number> = {
    all: guests.length,
    attending: counted.filter((g) => g.rsvp_status === 'attending').length,
    maybe: counted.filter((g) => g.rsvp_status === 'maybe').length,
    declined: counted.filter((g) => g.rsvp_status === 'declined').length,
    pending: counted.filter((g) => g.rsvp_status === null).length,
    notSent: counted.filter((g) => !g.link_sent_at).length,
  }
  const sent = guests.filter((g) => g.link_sent_at).length

  const shown = useMemo(() => {
    const q = normalizeName(query)
    return guests.filter((g) => {
      if (q && !normalizeName(g.name).includes(q)) return false
      if (filter === 'all') return true
      if (g.invitation_status === 'rejected') return false
      if (filter === 'notSent') return !g.link_sent_at
      return statusOf(g) === filter
    })
  }, [guests, query, filter])
  const answered = (g: CoupleGuest) => g.rsvp_status !== null || g.rsvp_at !== null

  const run = async <R extends { ok: boolean; error?: string }>(key: string, fn: () => Promise<R>, after: (r: R) => void) => {
    setError(null)
    setBusy(key)
    const r = await fn()
    setBusy(null)
    if (!r.ok) return setError(r.error ?? t('somethingWrong'))
    after(r)
  }

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap gap-2 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4"
        onSubmit={(e) => {
          e.preventDefault()
          const n = name.trim()
          if (!n) return
          void run('add', () => addGuest(n, age), (r) => {
            if (!('id' in r)) return
            setGuests((cur) => [...cur, { id: r.id, name: n, age_group: age, rsvp_status: null, rsvp_at: null, invitation_status: 'invited', link_sent_at: null } as CoupleGuest].sort((a, b) => a.name.localeCompare(b.name)))
            setName('')
          })
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={t('guestName')} aria-label={t('guestName')} className={`${input} min-w-48 flex-1`} />
        <select value={age} onChange={(e) => setAge(e.target.value)} aria-label={t('ageGroup')} className={input}>
          {AGES.map((a) => (
            <option key={a} value={a}>{t(`age_${a}`)}</option>
          ))}
        </select>
        <button type="submit" disabled={busy === 'add' || !name.trim()} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">+ {t('addGuest')}</button>
      </form>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {/* The events guests answer for: you can rename them; the counts are for the extra events. */}
      {days.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-gray-200 bg-white p-3 sm:p-4">
          <p className="text-sm font-medium text-gray-900">{t('eventsTitle')}</p>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {days.map((d) => {
              const c = d.isMain ? null : dayCounts(d.id, counted.map((g) => g.id), answers, exclusions)
              return (
                <li key={d.id} className="space-y-1">
                  <input
                    value={dayNames[d.id] ?? d.name}
                    maxLength={60}
                    aria-label={t('eventName')}
                    disabled={busy === `day-${d.id}`}
                    onChange={(e) => setDayNames((n) => ({ ...n, [d.id]: e.target.value }))}
                    onBlur={() => {
                      const v = (dayNames[d.id] ?? '').trim()
                      if (!v) return setDayNames((n) => ({ ...n, [d.id]: d.name }))
                      if (v === d.name) return
                      void run(`day-${d.id}`, () => renameRsvpDay(d.id, v), () => setDays((cur) => cur.map((x) => (x.id === d.id ? { ...x, name: v } : x))))
                    }}
                    className={`${input} w-full`}
                  />
                  <p className="text-xs text-gray-500">{c ? t('eventCounts', { yes: c.yes, no: c.no, pending: c.pending }) + (c.out > 0 ? ` · ${t('eventNotInvitedCount', { count: c.out })}` : '') : t('eventMainHint')}</p>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="rounded-2xl border border-gray-200 bg-white">
        <div className="space-y-3 border-b border-gray-100 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-gray-600">{t('guestCount', { count: guests.length, sent })}</p>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')} className={`${input} w-full sm:w-60`} />
          </div>
          <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]" role="group" aria-label={t('filter')}>
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs ${filter === f ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
              >
                {t(`filter_${f}`)} <span className="tabular-nums opacity-70">{counts[f]}</span>
              </button>
            ))}
          </div>
        </div>

        <ul className="divide-y divide-gray-100">
          {shown.map((g) => {
            const st = statusOf(g)
            const ageKey = ((AGES as readonly string[]).includes(g.age_group) ? g.age_group : 'adult') as (typeof AGES)[number]
            return (
              <li key={g.id} className="flex items-start gap-3 px-3 py-3 sm:items-center sm:px-4">
                <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-medium text-brand-700">{initials(g.name)}</span>
                {/* Phone: name and remove on top, the two labels on their own line. Wider screens: one line. */}
                <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
                  <span className="order-1 min-w-0">
                    <span className="block break-words text-sm font-medium text-gray-900">{g.name}</span>
                    <span className="block text-xs text-gray-500">{t(`age_${ageKey}`)}</span>
                  </span>
                  <span className="order-3 col-span-2 flex flex-wrap items-center gap-2 sm:order-2 sm:col-span-1">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs ${PILL[st]}`}>{extras.length > 0 && st !== 'rejected' ? `${days.find((d) => d.isMain)?.name ?? ''}: ` : ''}{t(`rsvp_${st}`)}</span>
                    {st !== 'rejected' && extras.map((d) => {
                      const a = answers[g.id]?.[d.id]
                      const invited = isInvited(exclusions, g.id, d.id)
                      const key = `${g.id}:${d.id}`
                      // Click to leave the guest out of this event (or invite them again). Taking away an answer asks first.
                      const toggle = () =>
                        void run(key, () => setDayInvite(g.id, d.id, !invited), () => {
                          setConfirm(null)
                          setExclusions((cur) => {
                            const mine = new Set(cur[g.id] ?? [])
                            if (invited) mine.add(d.id)
                            else mine.delete(d.id)
                            return { ...cur, [g.id]: mine }
                          })
                          if (invited) setAnswers((cur) => ({ ...cur, [g.id]: Object.fromEntries(Object.entries(cur[g.id] ?? {}).filter(([k]) => k !== d.id)) }))
                        })
                      if (confirm === key) {
                        return (
                          <span key={d.id} className="flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs text-red-800">
                            {t('uninviteConfirm', { event: d.name })}
                            <button type="button" disabled={busy === key} onClick={toggle} className="font-medium underline">{t('uninviteYes')}</button>
                            <button type="button" onClick={() => setConfirm(null)} className="text-gray-500">{t('keep')}</button>
                          </span>
                        )
                      }
                      return (
                        <button
                          key={d.id}
                          type="button"
                          aria-pressed={invited}
                          disabled={busy === key}
                          title={invited ? t('uninviteHint', { event: d.name }) : t('inviteHint', { event: d.name })}
                          onClick={() => (invited && a !== undefined ? setConfirm(key) : toggle())}
                          className={`rounded-full px-2.5 py-0.5 text-xs disabled:opacity-50 ${!invited ? 'border border-dashed border-gray-300 text-gray-400 line-through' : a === true ? PILL.attending : a === false ? PILL.declined : PILL.pending}`}
                        >
                          {d.name}: {!invited ? t('eventNotInvited') : a === true ? t('eventYes') : a === false ? t('eventNo') : '—'}
                        </button>
                      )
                    })}
                    <button
                      type="button"
                      aria-pressed={!!g.link_sent_at}
                      disabled={busy === g.id}
                      onClick={() => {
                        const on = !g.link_sent_at
                        void run(g.id, () => setLinkSent(g.id, on), () => setGuests((cur) => cur.map((x) => (x.id === g.id ? { ...x, link_sent_at: on ? new Date().toISOString() : null } : x))))
                      }}
                      className={`flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs disabled:opacity-50 ${g.link_sent_at ? 'border-brand-200 bg-brand-50 text-brand-800' : 'border-dashed border-gray-300 text-gray-500 hover:border-gray-400'}`}
                    >
                      {g.link_sent_at ? '✓ ' + t('linkSent') : t('markLinkSent')}
                    </button>
                  </span>
                  <span className="order-2 min-w-16 text-right sm:order-3">
                    {answered(g) ? (
                      <span className="text-[11px] text-gray-400" title={t('cannotRemoveAnswered')}>{t('answered')}</span>
                    ) : confirm === g.id ? (
                      <span className="flex items-center justify-end gap-2">
                        <button type="button" disabled={busy === g.id} onClick={() => run(g.id, () => removeGuest(g.id), () => { setGuests((cur) => cur.filter((x) => x.id !== g.id)); setConfirm(null) })} className="rounded-md bg-red-600 px-2 py-0.5 text-xs text-white">{t('remove')}</button>
                        <button type="button" onClick={() => setConfirm(null)} className="text-xs text-gray-500">{t('keep')}</button>
                      </span>
                    ) : (
                      <button type="button" onClick={() => setConfirm(g.id)} aria-label={`${t('remove')}: ${g.name}`} title={t('remove')} className="rounded-md px-1.5 text-base leading-none text-gray-300 hover:bg-red-50 hover:text-red-600">
                        ×
                      </button>
                    )}
                  </span>
                </div>
              </li>
            )
          })}
          {shown.length === 0 && <li className="px-4 py-10 text-center text-sm text-gray-500">{guests.length === 0 ? t('noGuests') : t('noMatchFilter')}</li>}
        </ul>
      </div>
    </div>
  )
}
