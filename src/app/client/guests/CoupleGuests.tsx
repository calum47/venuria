'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { normalizeName } from '@/lib/rsvp'
import { addGuest, removeGuest, setLinkSent } from '../actions'

export type CoupleGuest = {
  id: string
  name: string
  age_group: string
  rsvp_status: 'attending' | 'declined' | 'maybe' | null
  rsvp_at: string | null
  invitation_status: string | null
  link_sent_at: string | null
}

const input = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900'
const AGES = ['adult', 'teen', 'child', 'baby'] as const

export default function CoupleGuests({ initial }: { initial: CoupleGuest[] }) {
  const t = useTranslations('CoupleArea')
  const [guests, setGuests] = useState(initial)
  const [name, setName] = useState('')
  const [age, setAge] = useState<string>('adult')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)

  const shown = useMemo(() => {
    const q = normalizeName(query)
    return q ? guests.filter((g) => normalizeName(g.name).includes(q)) : guests
  }, [guests, query])
  const sent = guests.filter((g) => g.link_sent_at).length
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
        className="flex flex-wrap gap-2 rounded-2xl border border-gray-200 bg-white p-4"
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
        <button type="submit" disabled={busy === 'add' || !name.trim()} className="rounded-lg bg-brand-600 px-4 py-2 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{t('addGuest')}</button>
      </form>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-600">{t('guestCount', { count: guests.length, sent })}</p>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('search')} aria-label={t('search')} className={`${input} w-56`} />
      </div>

      <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
        {shown.map((g) => (
          <li key={g.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
            <span className="min-w-0 flex-1">
              <span className="text-gray-900">{g.name}</span>
              <span className="ml-2 text-xs text-gray-500">
                {t(`age_${((AGES as readonly string[]).includes(g.age_group) ? g.age_group : 'adult') as (typeof AGES)[number]}`)}
                {' · '}
                {g.invitation_status === 'rejected' ? t('rsvp_rejected') : t(`rsvp_${g.rsvp_status ?? 'pending'}`)}
              </span>
            </span>
            <label className="flex items-center gap-1.5 text-xs text-gray-600">
              <input
                type="checkbox"
                checked={!!g.link_sent_at}
                disabled={busy === g.id}
                onChange={(e) => {
                  const on = e.target.checked
                  void run(g.id, () => setLinkSent(g.id, on), () => setGuests((cur) => cur.map((x) => (x.id === g.id ? { ...x, link_sent_at: on ? new Date().toISOString() : null } : x))))
                }}
              />
              {t('linkSent')}
            </label>
            {answered(g) ? (
              <span className="text-[11px] text-gray-400" title={t('cannotRemoveAnswered')}>{t('answered')}</span>
            ) : confirm === g.id ? (
              <span className="flex items-center gap-2">
                <button type="button" disabled={busy === g.id} onClick={() => run(g.id, () => removeGuest(g.id), () => { setGuests((cur) => cur.filter((x) => x.id !== g.id)); setConfirm(null) })} className="rounded-lg bg-red-600 px-2 py-1 text-xs text-white">{t('remove')}</button>
                <button type="button" onClick={() => setConfirm(null)} className="text-xs text-gray-500">{t('keep')}</button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirm(g.id)} className="text-xs text-gray-400 hover:text-red-600">{t('remove')}</button>
            )}
          </li>
        ))}
        {shown.length === 0 && <li className="px-4 py-6 text-sm text-gray-500">{t('noGuests')}</li>}
      </ul>
    </div>
  )
}
