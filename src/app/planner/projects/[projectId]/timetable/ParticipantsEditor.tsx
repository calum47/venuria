'use client'

import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { DbTimetableParticipant } from '@/types/db'
import { clockText } from '@/lib/timetable'

/** `role` marks the Bride / Groom among the guests. */
export type PersonOption = { kind: 'vendor' | 'guest' | 'team_member'; id: string; label: string; role?: 'bride' | 'groom' }

/** One person of the activity while it is being edited. Times are typed text until saved. */
export type ParticipantDraft = {
  key: string
  kind: PersonOption['kind']
  refId: string
  label: string
  full: boolean
  startText: string
  endText: string
}

export function draftsFrom(rows: DbTimetableParticipant[]): ParticipantDraft[] {
  return [...rows]
    .sort((a, b) => a.position - b.position)
    .map((r) => ({
      key: r.id,
      kind: r.kind,
      refId: (r.vendor_id ?? r.guest_id ?? r.planner_id) as string,
      label: r.label,
      full: r.full_activity,
      startText: r.start_min === null ? '' : clockText(r.start_min),
      endText: r.end_min === null ? '' : clockText(r.end_min),
    }))
}

const input = 'w-16 rounded-lg border border-gray-300 bg-white px-2 py-1 text-center text-xs tabular-nums focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100'

/** The "People" section of an activity: vendors, guests (mainly the couple) and the planner's own team, each with their own times or "Full activity". */
export default function ParticipantsEditor({
  people,
  setPeople,
  options,
  blockStart,
  blockEnd,
}: {
  people: ParticipantDraft[]
  setPeople: (next: ParticipantDraft[]) => void
  options: PersonOption[]
  /** Clock text of the activity, used to prefill a person's own times. */
  blockStart: string
  blockEnd: string
}) {
  const tr = useTranslations('Timetable')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)

  const taken = useMemo(() => new Set(people.map((p) => `${p.kind}:${p.refId}`)), [people])
  // Without a search only vendors, the couple and the team are offered; other guests appear once a name is typed.
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    const free = options.filter((o) => !taken.has(`${o.kind}:${o.id}`))
    if (q === '') return free.filter((o) => o.kind !== 'guest' || o.role).sort((a, b) => (a.role ? 0 : 1) - (b.role ? 0 : 1)).slice(0, 40)
    return free.filter((o) => o.label.toLowerCase().includes(q)).slice(0, 12)
  }, [options, taken, query])

  const roleOf = useMemo(() => new Map(options.filter((o) => o.role).map((o) => [`${o.kind}:${o.id}`, o.role] as const)), [options])
  const kindLabel = (k: PersonOption['kind'], role?: 'bride' | 'groom') =>
    k === 'vendor' ? tr('personVendor') : k === 'guest' ? (role ? tr(role === 'bride' ? 'personBride' : 'personGroom') : tr('personGuest')) : tr('personTeam')
  const update = (key: string, patch: Partial<ParticipantDraft>) => setPeople(people.map((p) => (p.key === key ? { ...p, ...patch } : p)))
  const add = (o: PersonOption) => {
    setPeople([...people, { key: `new-${o.kind}-${o.id}`, kind: o.kind, refId: o.id, label: o.label, full: true, startText: blockStart, endText: blockEnd }])
    setQuery('')
  }

  return (
    <section className="space-y-2">
      <p className="text-xs font-medium text-gray-600">{tr('people')}</p>
      {people.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200">
          {people.map((p) => (
            <li key={p.key} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-gray-900">{p.label}<span className="ml-1.5 text-[11px] text-gray-400">{kindLabel(p.kind, roleOf.get(`${p.kind}:${p.refId}`))}</span></span>
              <button
                type="button"
                role="switch"
                aria-checked={p.full}
                onClick={() => update(p.key, { full: !p.full })}
                className={`rounded-full px-2.5 py-0.5 text-[11px] ${p.full ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:ring-gray-300'}`}
              >
                {tr('fullActivity')}
              </button>
              {!p.full && (
                <span className="flex items-center gap-1">
                  <input value={p.startText} onChange={(e) => update(p.key, { startText: e.target.value })} aria-label={tr('start')} inputMode="numeric" className={input} />
                  <span className="text-gray-400" aria-hidden>→</span>
                  <input value={p.endText} onChange={(e) => update(p.key, { endText: e.target.value })} aria-label={tr('end')} inputMode="numeric" className={input} />
                </span>
              )}
              <button type="button" onClick={() => setPeople(people.filter((x) => x.key !== p.key))} aria-label={tr('removePerson', { name: p.label })} className="rounded-lg px-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700">×</button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <input
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          placeholder={tr('addPerson')}
          aria-label={tr('addPerson')}
          className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
        {open && matches.length > 0 && (
          <ul className="absolute z-20 mt-1 max-h-60 w-full overflow-auto rounded-xl border border-gray-200 bg-white py-1 shadow-lg">
            {matches.map((o) => (
              <li key={`${o.kind}:${o.id}`}>
                <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(o)} className="flex w-full items-center justify-between px-3 py-1.5 text-left text-sm hover:bg-gray-50">
                  <span className="truncate">{o.label}</span>
                  <span className="ml-2 shrink-0 text-[11px] text-gray-400">{kindLabel(o.kind, o.role)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
