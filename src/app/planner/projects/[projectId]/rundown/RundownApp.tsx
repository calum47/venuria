'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import type { Locale } from '@/i18n/config'
import type { DbProjectDay, DbTeamVendor, DbTimetableBlock, DbTimetableParticipant, DbTimetableShift } from '@/types/db'
import { updateBlock } from '@/lib/supabase/timetableQueries'
import { durationLabel, formatRange, participantRange, readableText, rundownRows, sortParticipants } from '@/lib/timetable'
import { applyShifts } from '@/lib/dayOf'
import { formatDate } from '@/lib/projectDates'

/** What was requested from a Venuria vendor for this project (planner summary), shown under the Materials of the blocks that vendor is tagged on. */
export type RequestedLine = { item: string; vendor: string; requested: number; granted: number; status: 'pending' | 'accepted' }

type Props = {
  /** team_vendors.id -> lines requested from that vendor. */
  requested?: Record<string, RequestedLine[]>
  projectId: string
  title: string
  eventDate: string | null
  days: DbProjectDay[]
  initialBlocks: DbTimetableBlock[]
  /** Migration 084: the people in each activity. */
  participants?: DbTimetableParticipant[]
  vendors: DbTeamVendor[]
  readOnly?: boolean
  /** Live changes on the day (migration 071): times shown include them. */
  shifts?: DbTimetableShift[]
  /** Where "Go to timetable" leads when there is nothing yet (vendors have their own read-only timetable page). */
  timetableHref?: string
}

const btn = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const chipBase = 'rounded-full border px-3 py-1 text-xs'

function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : fallback
}

export default function RundownApp({ projectId, title, eventDate, days, initialBlocks, participants = [], vendors, readOnly = false, timetableHref, requested, shifts = [] }: Props) {
  const t = useTranslations('Timetable')
  const tip = useTranslations('Tips')
  const locale = useLocale() as Locale
  const [blocks, setBlocks] = useState<DbTimetableBlock[]>(initialBlocks)
  const [filter, setFilter] = useState<Set<string>>(new Set())
  const [dayFilter, setDayFilter] = useState<string>('all')
  const [error, setError] = useState<string | null>(null)

  const peopleByBlock = useMemo(() => {
    const m = new Map<string, DbTimetableParticipant[]>()
    for (const p of participants) m.set(p.block_id, [...(m.get(p.block_id) ?? []), p])
    return m
  }, [participants])
  const participantVendors = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const [id, list] of peopleByBlock) m.set(id, list.filter((p) => p.vendor_id).map((p) => p.vendor_id as string))
    return m
  }, [peopleByBlock])
  const vendorById = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors])
  const sortedDays = useMemo(() => [...days].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at)), [days])
  const shownDays = dayFilter === 'all' ? sortedDays : sortedDays.filter((d) => d.id === dayFilter)
  const usedVendorIds = useMemo(() => new Set([...blocks.map((b) => b.vendor_id), ...participants.map((p) => p.vendor_id)].filter((x): x is string => !!x)), [blocks, participants])
  const filterVendors = vendors.filter((v) => usedVendorIds.has(v.id))
  const filtered = filter.size > 0

  const toggleVendor = (id: string) =>
    setFilter((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const patch = async (b: DbTimetableBlock, fields: Parameters<typeof updateBlock>[1]) => {
    setError(null)
    // The row may show shifted times; what is restored on failure is the stored block.
    const before = blocks.find((x) => x.id === b.id) ?? b
    setBlocks((prev) => prev.map((x) => (x.id === b.id ? { ...x, ...fields } : x)))
    try {
      const saved = await updateBlock(b.id, fields)
      setBlocks((prev) => prev.map((x) => (x.id === saved.id ? saved : x)))
    } catch (e) {
      setBlocks((prev) => prev.map((x) => (x.id === before.id ? before : x)))
      setError(errMsg(e, t('somethingWrong')))
    }
  }

  if (days.length === 0 || blocks.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center print:hidden">
        <p className="text-sm text-gray-600">{t('nothingYet')}</p>
        <Link href={timetableHref ?? `/planner/projects/${projectId}/timetable`} className="mt-3 inline-block rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700">{t('goToTimetable')}</Link>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2 print:hidden">
        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {sortedDays.length > 1 && (
            <select value={dayFilter} onChange={(e) => setDayFilter(e.target.value)} aria-label={t('day')} className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700">
              <option value="all">{t('allDays')}</option>
              {sortedDays.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
          )}
          <span className="ml-1 text-xs text-gray-400">{t('exportFor')}</span>
          <button type="button" aria-pressed={!filtered} onClick={() => setFilter(new Set())} className={`${chipBase} ${!filtered ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}>{t('everyone')}</button>
          {filterVendors.map((v) => {
            const on = filter.has(v.id)
            return (
              <button
                key={v.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleVendor(v.id)}
                className={`${chipBase} ${on ? 'border-transparent' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
                style={on ? { background: v.colour, color: readableText(v.colour) } : undefined}
              >
                {v.name}
              </button>
            )
          })}
          <span className="flex-1" />
          <button type="button" onClick={() => window.print()} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700">{t('printSavePdf')}</button>
        </div>
        <p className="text-[11px] text-gray-400">
          {filtered ? `${t('onlySelectedVendors')} ` : ''}
          {t('switchesHelp')}
        </p>
      </div>

      {/* Printed / saved as PDF only: a title block in the same style as the project PDF. */}
      <header className="hidden print:block">
        <div className="mb-3 h-1.5 w-full bg-brand-600 [print-color-adjust:exact]" />
        <p className="flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.18em] text-gray-500">{t('rundownTitle')}{!readOnly && <InfoTip text={tip('rundown')} className="print:hidden" />}</p>
        <h1 className="mt-1 text-3xl font-semibold text-gray-900">{title}</h1>
        <p className="mt-1 text-sm text-gray-600">
          {eventDate ? formatDate(eventDate, locale) : ''}
          {filtered && (
            <span>
              {eventDate ? ' · ' : ''}
              {t('printFor', { vendors: filterVendors.filter((v) => filter.has(v.id)).map((v) => v.name).join(', ') })}
            </span>
          )}
        </p>
        <div className="relative mt-3 h-px w-full bg-gray-200 [print-color-adjust:exact]">
          <span className="absolute left-0 top-[-1px] h-[3px] w-12 bg-brand-600 [print-color-adjust:exact]" />
        </div>
      </header>

      {shownDays.map((d) => {
        const dayBlocks = blocks.filter((b) => b.day_id === d.id)
        const rows = rundownRows(applyShifts(dayBlocks, shifts.filter((x) => x.day_id === d.id)), vendorById, filter, participantVendors)
        if (rows.length === 0 && filtered) return null
        return (
          <section key={d.id} data-tour={d.id === shownDays[0]?.id ? 'rundown-list' : undefined} className="space-y-2 break-inside-avoid-page">
            <h2 className="text-lg font-medium text-gray-900 print:mt-5 print:flex print:items-baseline print:gap-2 print:border-b print:border-gray-300 print:pb-1 print:text-base print:font-semibold print:text-brand-700 print:[print-color-adjust:exact]">
              {d.label}
              {d.day_date && <span className="print:text-xs print:font-normal print:text-gray-500">{` · ${formatDate(d.day_date, locale)}`}</span>}
              {rows.length > 0 && <span className="hidden print:ml-auto print:inline print:text-xs print:font-normal print:text-gray-500">{t('printItems', { count: rows.length })}</span>}
            </h2>
            {rows.length === 0 ? (
              <p className="text-sm text-gray-500">{t('noBlocksDay')}</p>
            ) : (
              <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm print:divide-gray-200 print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
                {rows.map((r) => (
                  <RundownEntry key={r.block.id} row={r} vendor={r.block.vendor_id ? vendorById.get(r.block.vendor_id) : undefined} onPatch={patch} readOnly={readOnly} requested={r.block.vendor_id ? requested?.[r.block.vendor_id] : undefined} people={peopleByBlock.get(r.block.id)} storedStart={dayBlocks.find((x) => x.id === r.block.id)?.start_min ?? r.block.start_min} vendorFilter={filter} />
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

function RundownEntry({
  row,
  vendor,
  onPatch,
  readOnly,
  requested,
  people,
  storedStart,
  vendorFilter,
}: {
  requested?: RequestedLine[]
  people?: DbTimetableParticipant[]
  /** The block's own start before live shifts, to move people's own times by the same amount. */
  storedStart: number
  /** Vendors chosen for the export; empty = everyone. */
  vendorFilter: ReadonlySet<string>
  row: ReturnType<typeof rundownRows<DbTimetableBlock>>[number]
  vendor: DbTeamVendor | undefined
  onPatch: (b: DbTimetableBlock, f: Parameters<typeof updateBlock>[1]) => Promise<void>
  readOnly: boolean
}) {
  const t = useTranslations('Timetable')
  const { block: b } = row
  const [editMaterials, setEditMaterials] = useState(false)
  const [draft, setDraft] = useState(b.materials.join('\n'))

  const saveMaterials = async () => {
    const items = draft.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 50)
    setEditMaterials(false)
    if (items.join('\n') !== b.materials.join('\n')) await onPatch(b, { materials: items })
    setDraft(items.join('\n'))
  }

  return (
    <li
      className="flex gap-4 px-4 py-2.5 text-sm break-inside-avoid print:border-l-[3px] print:py-2 print:pl-3 print:pr-0 print:even:bg-gray-50 print:[print-color-adjust:exact]"
      style={{ borderLeftColor: vendor?.colour ?? 'transparent' }}
    >
      <div className="w-32 shrink-0 print:w-28">
        <p className="font-medium tabular-nums text-gray-900 print:text-[13px] print:font-semibold">{formatRange(b.start_min, b.end_min)}</p>
        {'moved' in b && typeof b.moved === 'number' && b.moved !== 0 && (
          <p className="text-[11px] font-medium text-brand-700">{b.moved > 0 ? '+' : ''}{b.moved} min</p>
        )}
        <p className="text-xs text-gray-500">{durationLabel(b.start_min, b.end_min)}</p>
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium text-gray-900">{b.title}</p>
        {(row.vendorName || row.contact.length > 0 || row.instagram) && (
          <p className="text-gray-700">
            {row.vendorName && (
              <span className="mr-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs print:[print-color-adjust:exact]" style={vendor ? { background: vendor.colour, color: readableText(vendor.colour) } : undefined}>
                {row.vendorName}
              </span>
            )}
            {row.contact.length > 0 && <span className="mr-2">{row.contact.join(' · ')}</span>}
            {row.instagram && <span className="text-gray-600">{row.instagram}</span>}
          </p>
        )}
        {people && people.length > 0 && <Participants block={b} people={people} shift={b.start_min - storedStart} vendorFilter={vendorFilter} />}
        {b.person && <p className="text-gray-700">{t('inCharge', { person: b.person })}</p>}
        {b.notes && <p className="whitespace-pre-line text-gray-600">{b.notes}</p>}
        {((requested?.length ?? 0) > 0 || b.materials.length > 0) && !editMaterials && (
          <div>
            <p className="text-xs font-medium text-gray-500">{t('materials')}</p>
            <ul className="list-inside list-disc text-gray-700">
              {/* Filled in from the planner summary: what was requested from this vendor for the project. */}
              {requested?.map((r, i) => (
                <li key={`req-${i}`}>
                  {r.status === 'pending'
                    ? t('materialPending', { count: r.requested, item: r.item, vendor: r.vendor })
                    : r.granted < r.requested
                      ? t('materialPartial', { count: r.granted, item: r.item, asked: r.requested })
                      : t('materialConfirmed', { count: r.granted, item: r.item })}
                </li>
              ))}
              {b.materials.map((m, i) => <li key={i}>{m}</li>)}
            </ul>
          </div>
        )}
        {editMaterials && (
          <div className="space-y-1 print:hidden">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={4}
              autoFocus
              aria-label={t('materialsAria')}
              placeholder={t('materialsPlaceholder')}
              className="w-full rounded-lg border border-gray-200 px-2 py-1 text-sm"
            />
            <div className="flex gap-2">
              <button type="button" onClick={saveMaterials} className={btn}>{t('saveMaterials')}</button>
              <button type="button" onClick={() => { setDraft(b.materials.join('\n')); setEditMaterials(false) }} className={btn}>{t('cancel')}</button>
            </div>
          </div>
        )}

        {/* Editing controls never print */}
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 pt-0.5 print:hidden">
          {vendor && (
            <>
              <span className="mr-0.5 text-[11px] text-gray-400">{t('showLabel')}</span>
              {([
                ['show_vendor', t('showVendor')],
                ['show_contact', t('showContact')],
                ['show_instagram', t('showInstagram')],
              ] as const).map(([field, text]) => (
                <button
                  key={field}
                  type="button"
                  disabled={readOnly}
                  aria-pressed={b[field]}
                  onClick={() => onPatch(b, { [field]: !b[field] })}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] disabled:cursor-default ${b[field] ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-400 line-through'}`}
                >
                  {text}
                </button>
              ))}
            </>
          )}
          {!readOnly && !editMaterials && (
            <button type="button" onClick={() => setEditMaterials(true)} className="rounded-full px-2.5 py-0.5 text-[11px] text-gray-500 hover:text-gray-800">
              {b.materials.length > 0 ? t('editMaterials') : t('addMaterials')}
            </button>
          )}
        </div>
      </div>
    </li>
  )
}

/** The people of an activity with their times ("Full activity" or their own range). With vendors chosen for the export, only those vendors' lines. */
function Participants({ block, people, shift, vendorFilter }: { block: DbTimetableBlock; people: DbTimetableParticipant[]; shift: number; vendorFilter: ReadonlySet<string> }) {
  const t = useTranslations('Timetable')
  const list = sortParticipants(vendorFilter.size > 0 ? people.filter((p) => p.vendor_id !== null && vendorFilter.has(p.vendor_id)) : people)
  if (list.length === 0) return null
  return (
    <div>
      <p className="text-xs font-medium text-gray-500">{t('people')}</p>
      <ul className="text-gray-700">
        {list.map((p) => {
          const r = participantRange(p, block, shift)
          return (
            <li key={p.id} className="flex gap-3">
              <span className="min-w-0 flex-1 truncate">{p.label}</span>
              <span className="shrink-0 tabular-nums text-gray-600">{r.full ? t('fullActivity') : formatRange(r.start, r.end)}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
