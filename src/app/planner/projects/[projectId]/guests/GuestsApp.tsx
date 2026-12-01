'use client'

import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import type { Tr } from '@/i18n/types'

import type { DbAgeGroup, DbGuest, DbGuestFamily, DbGuestLink, DbGuestRsvpVersion, DbGuestStay, DbProjectDay, DbProjectRsvp, DbRsvpEvent, DbRsvpHotel, DbRsvpPhoto, DbTimetableBlock } from '@/types/db'
import {
  createFamily,
  createGuest,
  deleteGuestAndPhoto,
  deleteGuestsAndPhotos,
  deleteStays,
  dismissSeatFlag,
  removeGuestPhoto,
  renameFamily,
  restoreSeatFlag,
  saveStays,
  setGuestFamily,
  updateGuest,
  uploadGuestPhoto,
} from '@/lib/supabase/guestQueries'
import {
  ageLabel,
  NO_FILTERS,
  filterGuests,
  familyMembers,
  guestStats,
  hasDietary,
  initials,
  nightsInRange,
  runLabel,
  seatLabel,
  shortDate,
  sortGuests,
  stayRuns,
  staySummary,
  type GuestFilters,
  type SeatInfo,
} from '@/lib/guests'
import { prepareGuestPhoto } from '@/lib/guestPhoto'
import { addGuestLink, deleteGuestLink, markRsvpReviewed, setGuestRejected, setGuestRsvp } from '@/lib/supabase/rsvpQueries'
import { RSVP_STATUSES, nearestNames, type RsvpStatus } from '@/lib/rsvp'
import { linksOf, storedLink, type LinkChoice, type LinkKind } from '@/lib/guestLinks'
import RsvpPanel from './RsvpPanel'
import GuestImport from '@/components/guests/GuestImport'
import { addDays, todayIso } from '@/lib/projectDates'
import { requestBellRefresh } from '@/lib/notifications'

type Props = {
  projectId: string
  teamId: string
  eventDate: string | null
  initialGuests: DbGuest[]
  initialFamilies: DbGuestFamily[]
  initialStays: DbGuestStay[]
  initialLinks: DbGuestLink[]
  initialVersions: DbGuestRsvpVersion[]
  seats: Record<string, SeatInfo[]>
  initialPhotoUrls: Record<string, string>
  /** The project's RSVP link settings (null until the planner first opens them). */
  initialRsvp: DbProjectRsvp | null
  /** Site origin for building the public RSVP link. */
  origin: string
  hasContactEmail: boolean
  /** Migration 071: timetable days/blocks and the venue's time zone, for the RSVP "On the day" settings. */
  timetableDays: DbProjectDay[]
  timetableBlocks: DbTimetableBlock[]
  timezone: string
  /** RSVP page content (migration 026): area photos, hotels, and signed URLs for their images. */
  initialRsvpPhotos: DbRsvpPhoto[]
  initialRsvpHotels: DbRsvpHotel[]
  initialRsvpEvents: DbRsvpEvent[]
  initialRsvpUrls: Record<string, string>
  coupleNames: string | null
  venueName: string | null
  /** From ?guest=ID (the editor's "Edit details" link): open this guest's panel on load. */
  initialSelectedId?: string | null
  /** View-only access (a Member on a Public project they are not assigned to): nothing here can be changed. */
  readOnly?: boolean
}

const input = 'rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm text-gray-900'
const selectPill = 'rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700'
const btn = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const btnPrimary = 'rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50'
const chipBase = 'rounded-full border px-3 py-1 text-xs'

function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : fallback
}

export default function GuestsApp({ projectId, teamId, eventDate, initialGuests, initialFamilies, initialStays, initialLinks, initialVersions, seats, initialPhotoUrls, initialRsvp, origin, hasContactEmail, initialRsvpPhotos, initialRsvpHotels, initialRsvpEvents, initialRsvpUrls, coupleNames, venueName, timetableDays, timetableBlocks, timezone, initialSelectedId = null, readOnly = false }: Props) {
  const t = useTranslations('Guests')
  const locale = useLocale() as Locale
  const [guests, setGuests] = useState<DbGuest[]>(initialGuests)
  // The nav bell lists guests waiting for review: tell it when that number changes.
  const reviewCount = guests.filter((g) => g.rsvp_needs_review).length
  useEffect(() => {
    requestBellRefresh()
  }, [reviewCount])
  const [families, setFamilies] = useState<DbGuestFamily[]>(initialFamilies)
  const [stays, setStays] = useState<DbGuestStay[]>(initialStays)
  const [links, setLinks] = useState<DbGuestLink[]>(initialLinks)
  const versions = initialVersions
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>(initialPhotoUrls)
  const [filters, setFilters] = useState<GuestFilters>(NO_FILTERS)
  const [sortMode, setSortMode] = useState<'name' | 'family'>('name')
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId)
  const [error, setError] = useState<string | null>(null)
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)
  const [rsvpFilter, setRsvpFilter] = useState<'' | RsvpStatus | 'pending' | 'review' | 'newpeople'>('')

  const staysByGuest = useMemo(() => {
    const m: Record<string, DbGuestStay[]> = {}
    for (const s of stays) (m[s.guest_id] ??= []).push(s)
    return m
  }, [stays])
  const famById = useMemo(() => new Map(families.map((f) => [f.id, f])), [families])
  const stats = useMemo(() => guestStats(guests, seats), [guests, seats])
  const visible = useMemo(() => {
    const base = sortGuests(filterGuests(guests, filters, { families, seats, stays: staysByGuest }), families, sortMode)
    if (!rsvpFilter) return base
    return base.filter((g) =>
      rsvpFilter === 'review' ? g.rsvp_needs_review
      : rsvpFilter === 'newpeople' ? g.rsvp_needs_review && g.rsvp_review.some((r) => r.reason === 'no_match')
      : rsvpFilter === 'pending' ? !g.rsvp_status : g.rsvp_status === rsvpFilter,
    )
  }, [guests, filters, families, seats, staysByGuest, sortMode, rsvpFilter])
  const guestById = useMemo(() => new Map(guests.map((g) => [g.id, g])), [guests])
  // A guest deleted here takes their links with them in the database; mirror that so the list never shows a ghost.
  const liveLinks = useMemo(() => links.filter((l) => guestById.has(l.guest_a) && guestById.has(l.guest_b)), [links, guestById])
  const filtering = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS) || rsvpFilter !== ''
  const multiRoom = useMemo(() => new Set(Object.values(seats).flat().map((s) => s.room)).size > 1, [seats])
  const selected = selectedId ? guests.find((g) => g.id === selectedId) ?? null : null

  // Multi-select. Anything acted on is the ticked guests that are also currently shown, so a
  // filter can never leave hidden guests that a delete would take along by surprise.
  const [checked, setChecked] = useState<Set<string>>(new Set())
  const [confirmingBulk, setConfirmingBulk] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [bulkBusy, setBulkBusy] = useState(false)
  const checkedShown = useMemo(() => visible.filter((g) => checked.has(g.id)), [visible, checked])
  const nChecked = checkedShown.length
  const allShownChecked = visible.length > 0 && nChecked === visible.length
  const headerCheck = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (headerCheck.current) headerCheck.current.indeterminate = nChecked > 0 && !allShownChecked
  }, [nChecked, allShownChecked])
  // Deleting everyone in the project asks for one extra deliberate step.
  const deletingEveryone = nChecked > 0 && nChecked === guests.length

  /** Every change to the selection closes an open delete confirmation. */
  const pick = (next: Set<string>) => {
    setChecked(next)
    setConfirmingBulk(false)
    setBulkText('')
  }
  const toggleChecked = (id: string) => {
    const next = new Set(checked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    pick(next)
  }
  const toggleAllShown = () => pick(allShownChecked ? new Set() : new Set(visible.map((g) => g.id)))

  const deleteChecked = async () => {
    const victims = checkedShown
    if (victims.length === 0) return
    setError(null)
    setBulkBusy(true)
    try {
      const res = await deleteGuestsAndPhotos(victims)
      const gone = new Set(res.deletedIds)
      const goneFamilies = new Set(res.removedFamilyIds)
      setGuests((prev) => prev.filter((g) => !gone.has(g.id)))
      setStays((prev) => prev.filter((s) => !gone.has(s.guest_id)))
      if (goneFamilies.size) setFamilies((prev) => prev.filter((f) => !goneFamilies.has(f.id)))
      setChecked((prev) => new Set([...prev].filter((id) => !gone.has(id))))
      if (selectedId && gone.has(selectedId)) setSelectedId(null)
      if (res.error) {
        setError(t('bulkPartial', { deleted: res.deletedIds.length, total: victims.length, error: errMsg(res.error, t('somethingWrong')) }))
      } else {
        setConfirmingBulk(false)
        setBulkText('')
      }
    } finally {
      setBulkBusy(false)
    }
  }

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = newName.trim()
    if (!name) return
    setError(null)
    setAdding(true)
    try {
      const g = await createGuest(projectId, name)
      setGuests((prev) => [...prev, g])
      setNewName('')
      setSelectedId(g.id)
    } catch (err) {
      setError(errMsg(err, t('somethingWrong')))
    } finally {
      setAdding(false)
    }
  }

  const toggle = (k: 'vip' | 'speech' | 'dietary' | 'unseated') => setFilters((f) => ({ ...f, [k]: !f[k] }))
  const chip = (on: boolean) => `${chipBase} ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`

  return (
    <div className="space-y-4">
      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

      <fieldset disabled={readOnly} className="mx-0 mb-6 mt-0 min-w-0 border-0 p-0">
      <RsvpPanel
        projectId={projectId}
        origin={origin}
        initial={initialRsvp}
        guests={guests}
        teamId={teamId}
        initialPhotos={initialRsvpPhotos}
        initialHotels={initialRsvpHotels}
        initialEvents={initialRsvpEvents}
        eventDate={eventDate}
        initialUrls={initialRsvpUrls}
        hasContactEmail={hasContactEmail}
        coupleNames={coupleNames}
        venueName={venueName}
        days={timetableDays}
        blocks={timetableBlocks}
        timezone={timezone}
        readOnly={readOnly}
      />
      </fieldset>

      {importing && (
        <GuestImport
          projectId={projectId}
          existingNames={guests.map((g) => g.name)}
          onImported={(added, fams) => {
            setGuests((prev) => [...prev, ...added])
            if (fams.length) setFamilies((prev) => [...prev, ...fams])
          }}
          onClose={() => setImporting(false)}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <input
          value={filters.query}
          onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
          placeholder={t('searchPlaceholder')}
          className="w-64 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-sm text-gray-900"
          aria-label={t('searchGuests')}
        />
        <button type="button" onClick={() => toggle('vip')} aria-pressed={filters.vip} className={chip(filters.vip)}>{t('chipVip', { count: stats.vip })}</button>
        <button type="button" onClick={() => toggle('speech')} aria-pressed={filters.speech} className={chip(filters.speech)}>{t('chipSpeeches', { count: stats.speech })}</button>
        <button type="button" onClick={() => toggle('dietary')} aria-pressed={filters.dietary} className={chip(filters.dietary)}>{t('chipDietary', { count: stats.dietary })}</button>
        <button type="button" onClick={() => toggle('unseated')} aria-pressed={filters.unseated} className={chip(filters.unseated)}>{t('chipNeedsSeat', { count: stats.unseated })}</button>
        <select
          value={filters.familyId}
          onChange={(e) => setFilters((f) => ({ ...f, familyId: e.target.value }))}
          className={selectPill}
          aria-label={t('filterByFamily')}
        >
          <option value="">{t('allFamilies')}</option>
          {[...families].sort((a, b) => a.name.localeCompare(b.name)).map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
        <select value={rsvpFilter} onChange={(e) => setRsvpFilter(e.target.value as typeof rsvpFilter)} className={selectPill} aria-label={t('filterByRsvp')}>
          <option value="">{t('allAnswers')}</option>
          {RSVP_STATUSES.map((st) => <option key={st} value={st}>{t(`rsvp_${st}`)}</option>)}
          <option value="pending">{t('pending')}</option>
          <option value="review">{t('toReviewViaLink')}</option>
          <option value="newpeople">{t('newPeopleViaLink')}</option>
        </select>
        <select value={sortMode} onChange={(e) => setSortMode(e.target.value as 'name' | 'family')} className={selectPill} aria-label={t('sortGuests')}>
          <option value="name">{t('sortName')}</option>
          <option value="family">{t('sortFamily')}</option>
        </select>
        {filtering && <button type="button" onClick={() => { setFilters(NO_FILTERS); setRsvpFilter('') }} className="rounded-full px-2.5 py-1 text-xs text-gray-500 hover:text-gray-800">{t('clearFilters')}</button>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-xs text-gray-500">
          {filtering ? t('countFiltered', { shown: visible.length, total: stats.total }) : t('countGuests', { count: stats.total })}
          {stats.families > 0 ? t('countFamilies', { count: stats.families }) : ''}
          {readOnly ? t('hintReadOnly') : ''}
        </p>
        {!readOnly && (
          <form onSubmit={add} data-tour="guests-add" className="flex flex-wrap items-center gap-2">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('addPlaceholder')}
              maxLength={120}
              className="w-60 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-sm text-gray-900"
              aria-label={t('newGuestName')}
            />
            <button type="submit" disabled={adding || !newName.trim()} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{adding ? t('adding') : t('addGuest')}</button>
            <button type="button" onClick={() => setImporting(true)} className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50">{t('importFromFile')}</button>
          </form>
        )}
      </div>

      {nChecked > 0 && (
        <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm" role="region" aria-label={t('selectedGuests')}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-gray-900">
              {filtering ? t('selectedOfShown', { count: nChecked, shown: visible.length }) : t('selectedCount', { count: nChecked })}
            </span>
            {!allShownChecked && (
              <button type="button" onClick={() => pick(new Set(visible.map((g) => g.id)))} className={btn}>
                {filtering ? t('selectAllShown', { count: visible.length }) : t('selectAll', { count: visible.length })}
              </button>
            )}
            <button type="button" onClick={() => pick(new Set())} className={btn}>{t('clearSelection')}</button>
            {!confirmingBulk && (
              <button type="button" onClick={() => setConfirmingBulk(true)} className="rounded-lg border border-red-300 bg-white px-2.5 py-1 text-xs text-red-700 hover:bg-red-50">
                {t('deleteSelected')}
              </button>
            )}
          </div>
          {confirmingBulk && (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
              <p className="text-red-800">
                {t('confirmBulk', { count: nChecked })}
              </p>
              {deletingEveryone && (
                <label className="block text-xs text-red-800">
                  {t('everyGuestType')}
                  <input
                    value={bulkText}
                    onChange={(e) => setBulkText(e.target.value)}
                    className={input + ' ml-2 w-28'}
                    aria-label={t('typeDeleteAria')}
                    autoComplete="off"
                  />
                </label>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void deleteChecked()}
                  disabled={bulkBusy || (deletingEveryone && bulkText.trim().toUpperCase() !== t('deleteWord'))}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {bulkBusy ? t('deleting') : t('deleteN', { count: nChecked })}
                </button>
                <button type="button" onClick={() => { setConfirmingBulk(false); setBulkText('') }} disabled={bulkBusy} className={btn}>{t('cancel')}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {guests.length === 0 ? (
        <p data-tour="guest-list" className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center text-sm text-gray-500">
          {t('noGuestsYet')}
        </p>
      ) : visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center text-sm text-gray-500">{t('noGuestsMatch')}</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm" data-tour="guest-list">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50/70 text-[11px] uppercase tracking-wide text-gray-400">
              <tr>
                <th className="w-8 px-3 py-2">
                  <input
                    ref={headerCheck}
                    type="checkbox"
                    checked={allShownChecked}
                    onChange={toggleAllShown}
                    disabled={readOnly}
                    aria-label={filtering ? t('selectAllShownAria', { count: visible.length }) : t('selectAllAria', { count: visible.length })}
                  />
                </th>
                <th className="px-3 py-2">{t('colGuest')}</th>
                <th className="px-3 py-2">{t('colFamily')}</th>
                <th className="px-3 py-2">{t('colRsvp')}</th>
                <th className="hidden px-3 py-2 md:table-cell">{t('colDietary')}</th>
                <th className="px-3 py-2">{t('colSeat')}</th>
                <th className="hidden px-3 py-2 xl:table-cell">{t('colHotel')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((g, i) => {
                const fam = g.family_id ? famById.get(g.family_id) : undefined
                const newBlock = sortMode === 'family' && i > 0 && visible[i - 1].family_id !== g.family_id
                const gSeats = seats[g.id] ?? []
                const gStays = staysByGuest[g.id] ?? []
                const linkText = linksOf(g.id, liveLinks).map((l) => linkLabel(l.kind, guestById.get(l.otherId)?.name ?? '', t))
                const sub = [...linkText, g.notes ?? ''].filter(Boolean).join(' · ')
                return (
                  <tr
                    key={g.id}
                    onClick={() => setSelectedId(g.id)}
                    className={`cursor-pointer border-t hover:bg-gray-50 ${g.invitation_status === 'rejected' ? 'opacity-50' : ''} ${newBlock ? 'border-t-2 border-gray-300' : 'border-gray-100'} ${selectedId === g.id ? 'bg-amber-50' : ''}`}
                  >
                    <td className="px-3 py-1.5" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={checked.has(g.id)}
                        onChange={() => toggleChecked(g.id)}
                        disabled={readOnly}
                        aria-label={t('selectGuest', { name: g.name })}
                      />
                    </td>
                    <td className="max-w-[26rem] px-3 py-1.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={g.name} url={g.photo_path ? photoUrls[g.photo_path] : undefined} size={28} />
                        <div className="flex min-w-0 items-baseline gap-x-2">
                          <button type="button" onClick={() => setSelectedId(g.id)} aria-label={readOnly ? t('viewGuest', { name: g.name }) : t('editGuest', { name: g.name })} className="shrink-0 text-left font-medium text-gray-900 underline decoration-gray-300 underline-offset-2 hover:decoration-gray-900">{g.name}</button>
                          {g.is_vip && <span className="shrink-0"><Pill tone="amber">VIP</Pill></span>}
                          {g.gives_speech && <span className="shrink-0"><Pill tone="blue">{t('speech')}</Pill></span>}
                          {sub && <span className="truncate text-xs text-gray-400" title={sub}>{sub}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-gray-700">
                      {fam ? fam.name : <span className="text-gray-400">—</span>}
                      {g.age_group !== 'adult' && <span className="ml-1.5"><Pill tone="gray">{ageLabel(g.age_group, t)}</Pill></span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-1.5">
                      {g.rsvp_status ? <Pill tone={g.rsvp_status === 'attending' ? 'green' : g.rsvp_status === 'maybe' ? 'amber' : 'gray'}>{t(`rsvp_${g.rsvp_status}`)}</Pill> : <span className="text-gray-400">{t('pending')}</span>}
                      {g.invitation_status === 'rejected'
                        ? <span className="ml-1.5"><Pill tone="gray">{t('rejected')}</Pill></span>
                        : g.rsvp_needs_review && <span className="ml-1.5"><Pill tone="blue">{g.rsvp_review.some((r) => r.reason === 'no_match') ? t('notOnList') : t('toReview')}</Pill></span>}
                    </td>
                    <td className="hidden max-w-[12rem] px-3 py-1.5 text-gray-700 md:table-cell">
                      {hasDietary(g) ? <span className="block truncate" title={g.dietary ?? ''}>{g.dietary}</span> : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="max-w-[18rem] whitespace-nowrap px-3 py-1.5 text-gray-700">
                      {gSeats.length > 0
                        ? gSeats.map((s, i) => <div key={i} className="truncate" title={seatLabel(s, multiRoom, t)}>{seatLabel(s, multiRoom, t)}</div>)
                        : g.rsvp_status === 'declined'
                          ? <span className="text-gray-400">{t('notAttending')}</span>
                        : g.age_group === 'baby'
                          ? <span className="text-gray-400">{t('noSeatNeeded')}</span>
                          : g.seat_dismissed_at
                            ? <span className="text-gray-500" title={g.seat_dismissed_note ?? ''}>{t('noSeatNeeded')} <span className="text-xs text-gray-400">{t('dismissed')}</span></span>
                            : <span className="font-medium text-amber-700">{t('needsSeat')}</span>}
                    </td>
                    <td className="hidden max-w-[16rem] px-3 py-1.5 text-gray-700 xl:table-cell">
                      {gStays.length === 0 ? <span className="text-gray-400">—</span> : <span className="block truncate" title={staySummary(gStays, locale)}>{staySummary(gStays, locale)}</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <GuestPanel
          key={selected.id}
          guest={selected}
          guests={guests}
          families={families}
          stays={staysByGuest[selected.id] ?? []}
          allStays={stays}
          links={liveLinks}
          versions={versions}
          seats={seats[selected.id] ?? []}
          multiRoom={multiRoom}
          photoUrl={selected.photo_path ? photoUrls[selected.photo_path] : undefined}
          projectId={projectId}
          teamId={teamId}
          eventDate={eventDate}
          setGuests={setGuests}
          setFamilies={setFamilies}
          setStays={setStays}
          setLinks={setLinks}
          setPhotoUrls={setPhotoUrls}
          onSelect={setSelectedId}
          onClose={() => setSelectedId(null)}
          readOnly={readOnly}
        />
      )}
    </div>
  )
}

/** "Partner of Ana", "Kid of Ana", ... (name empty: just the label, for lists that print the name as a link). */
function linkLabel(kind: LinkKind, name: string, t: Tr): string {
  return name ? t(`link_${kind}`, { name }) : t(`link_${kind}`, { name: '' }).replace(/\s+$/, '')
}

// ── Small pieces ───────────────────────────────────────────────────────────────

function Pill({ tone, children }: { tone: 'amber' | 'blue' | 'gray' | 'green'; children: React.ReactNode }) {
  const c =
    tone === 'amber' ? 'bg-amber-100 text-amber-800'
    : tone === 'blue' ? 'bg-blue-100 text-blue-800'
    : tone === 'green' ? 'bg-green-100 text-green-800'
    : 'bg-gray-100 text-gray-700'
  return <span className={`rounded-lg px-1.5 py-0.5 text-[11px] font-medium ${c}`}>{children}</span>
}

function Avatar({ name, url, size }: { name: string; url?: string; size: number }) {
  const [failed, setFailed] = useState(false)
  const style = { width: size, height: size }
  if (url && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket, not a local asset
      <img src={url} alt="" style={style} className="rounded-full object-cover" onError={() => setFailed(true)} />
    )
  }
  return (
    <span style={{ ...style, fontSize: size * 0.36 }} className="flex items-center justify-center rounded-full bg-gray-200 font-medium text-gray-600" aria-hidden="true">
      {initials(name)}
    </span>
  )
}

// ── Detail panel ───────────────────────────────────────────────────────────────

type PanelProps = {
  guest: DbGuest
  guests: DbGuest[]
  families: DbGuestFamily[]
  stays: DbGuestStay[]
  allStays: DbGuestStay[]
  links: DbGuestLink[]
  versions: DbGuestRsvpVersion[]
  seats: SeatInfo[]
  multiRoom: boolean
  photoUrl: string | undefined
  projectId: string
  teamId: string
  eventDate: string | null
  setGuests: Dispatch<SetStateAction<DbGuest[]>>
  setFamilies: Dispatch<SetStateAction<DbGuestFamily[]>>
  setStays: Dispatch<SetStateAction<DbGuestStay[]>>
  setLinks: Dispatch<SetStateAction<DbGuestLink[]>>
  setPhotoUrls: Dispatch<SetStateAction<Record<string, string>>>
  onSelect: (id: string) => void
  onClose: () => void
  readOnly: boolean
}

function GuestPanel(p: PanelProps) {
  const t = useTranslations('Guests')
  const locale = useLocale() as Locale
  const { guest } = p
  const [name, setName] = useState(guest.name)
  const [notes, setNotes] = useState(guest.notes ?? '')
  const [dietary, setDietary] = useState(guest.dietary ?? '')
  const [age, setAge] = useState<DbAgeGroup>(guest.age_group)
  const [vip, setVip] = useState(guest.is_vip)
  const [speech, setSpeech] = useState(guest.gives_speech)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [dismissNote, setDismissNote] = useState('')
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  // family
  const [creatingFamily, setCreatingFamily] = useState(false)
  const [familyName, setFamilyName] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState('')

  // stays
  const [from, setFrom] = useState(p.eventDate ? addDays(p.eventDate, -1) : todayIso())
  const [to, setTo] = useState(p.eventDate ?? todayIso())
  const [hotel, setHotel] = useState('')

  const dirty =
    name.trim() !== guest.name ||
    (notes.trim() || null) !== guest.notes ||
    (dietary.trim() || null) !== guest.dietary ||
    age !== guest.age_group ||
    vip !== guest.is_vip ||
    speech !== guest.gives_speech

  const { onClose } = p
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dirty) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dirty, onClose])

  const run = async (key: string, fn: () => Promise<void>) => {
    setError(null)
    setBusy(key)
    try {
      await fn()
    } catch (e) {
      setError(errMsg(e, t('somethingWrong')))
    } finally {
      setBusy(null)
    }
  }

  const replaceGuest = (g: DbGuest) => p.setGuests((prev) => prev.map((x) => (x.id === g.id ? g : x)))

  const save = () =>
    run('save', async () => {
      if (!name.trim()) throw new Error(t('guestNeedsName'))
      const g = await updateGuest(guest.id, {
        name: name.trim(),
        notes: notes.trim() || null,
        dietary: dietary.trim() || null,
        age_group: age,
        is_vip: vip,
        gives_speech: speech,
      })
      replaceGuest(g)
    })

  const changeRsvp = (value: string) =>
    run('rsvp', async () => {
      replaceGuest(await setGuestRsvp(guest.id, value === '' ? null : (value as RsvpStatus)))
    })

  const reviewed = () =>
    run('review', async () => {
      replaceGuest(await markRsvpReviewed(guest.id))
    })

  const reject = (rejected: boolean) =>
    run('reject', async () => {
      replaceGuest(await setGuestRejected(guest.id, rejected))
    })

  // Links
  const guestName = (id: string) => p.guests.find((x) => x.id === id)?.name ?? ''
  const myLinks = linksOf(guest.id, p.links)
  const [linkChoice, setLinkChoice] = useState<LinkChoice>('partner')
  const [linkTarget, setLinkTarget] = useState('')
  const addLink = () =>
    run('link', async () => {
      if (!linkTarget) return
      const s = storedLink(linkChoice, guest.id, linkTarget)
      const created = await addGuestLink(p.projectId, s.a, s.b, s.relation)
      p.setLinks((prev) => [...prev, created])
      setLinkTarget('')
    })
  const removeLink = (id: string) =>
    run('link', async () => {
      await deleteGuestLink(id)
      p.setLinks((prev) => prev.filter((l) => l.id !== id))
    })

  // Why the row is flagged, and the closest names for a person who matched nobody.
  const noMatch = guest.rsvp_review.some((r) => r.reason === 'no_match')
  const similar = noMatch ? nearestNames(guest.name, p.guests.filter((x) => x.id !== guest.id)) : []
  const myVersions = p.versions.filter((v) => v.guest_id === guest.id).sort((a, b) => b.id - a.id).slice(0, 10)

  const dismissFlag = () =>
    run('dismiss', async () => {
      replaceGuest(await dismissSeatFlag(guest.id, dismissNote, t))
      setDismissNote('')
    })

  const restoreFlag = () =>
    run('restore', async () => {
      replaceGuest(await restoreSeatFlag(guest.id))
    })

  const choosePhoto = (file: File | null) =>
    run('photo', async () => {
      if (!file) return
      const jpeg = await prepareGuestPhoto(file, t)
      const { guest: g, url } = await uploadGuestPhoto({
        teamId: p.teamId,
        projectId: p.projectId,
        guestId: guest.id,
        jpeg,
        previousPath: guest.photo_path,
      })
      replaceGuest(g)
      if (g.photo_path && url) p.setPhotoUrls((prev) => ({ ...prev, [g.photo_path as string]: url }))
    })

  const dropPhoto = () =>
    run('photo', async () => {
      if (!guest.photo_path) return
      const g = await removeGuestPhoto(guest.id, guest.photo_path)
      replaceGuest(g)
      setConfirmRemovePhoto(false)
    })

  // ── family ──
  const familySizes = useMemo(() => {
    const m = new Map<string, number>()
    for (const g of p.guests) if (g.family_id) m.set(g.family_id, (m.get(g.family_id) ?? 0) + 1)
    return m
  }, [p.guests])
  const family = guest.family_id ? p.families.find((f) => f.id === guest.family_id) : undefined
  const others = familyMembers(p.guests, guest.family_id, guest.id)

  const moveToFamily = (familyId: string | null) =>
    run('family', async () => {
      const { guest: g, removedFamilyId } = await setGuestFamily(guest.id, familyId, guest.family_id)
      replaceGuest(g)
      if (removedFamilyId) p.setFamilies((prev) => prev.filter((f) => f.id !== removedFamilyId))
      setRenaming(false)
    })

  const startNewFamily = () => {
    const last = guest.name.trim().split(/\s+/).slice(-1)[0]
    setFamilyName(last && guest.name.trim().includes(' ') ? t('familySuffix', { name: last }) : '')
    setCreatingFamily(true)
  }

  const makeFamily = () =>
    run('family', async () => {
      if (!familyName.trim()) throw new Error(t('familyNeedsName'))
      const f = await createFamily(p.projectId, familyName)
      p.setFamilies((prev) => [...prev, f])
      const { guest: g, removedFamilyId } = await setGuestFamily(guest.id, f.id, guest.family_id)
      replaceGuest(g)
      if (removedFamilyId) p.setFamilies((prev) => prev.filter((x) => x.id !== removedFamilyId))
      setCreatingFamily(false)
    })

  const doRename = () =>
    run('family', async () => {
      if (!family) return
      if (!renameValue.trim()) throw new Error(t('familyNeedsName'))
      const f = await renameFamily(family.id, renameValue)
      p.setFamilies((prev) => prev.map((x) => (x.id === f.id ? f : x)))
      setRenaming(false)
    })

  // ── stays ──
  const runs = useMemo(() => stayRuns(p.stays), [p.stays])
  const knownHotels = useMemo(() => [...new Set(p.allStays.map((s) => s.hotel))].sort((a, b) => a.localeCompare(b)), [p.allStays])

  const addStay = () =>
    run('stay', async () => {
      if (!hotel.trim()) throw new Error(t('enterHotel'))
      const range = nightsInRange(from, to, t)
      if (!range.ok) throw new Error(range.error)
      const saved = await saveStays(p.projectId, guest.id, range.nights, hotel)
      const nights = new Set(range.nights)
      p.setStays((prev) => [...prev.filter((s) => !(s.guest_id === guest.id && nights.has(s.night))), ...saved])
    })

  const removeRun = (r: { hotel: string; from: string; to: string }) =>
    run('stay', async () => {
      const ids = p.stays.filter((s) => s.hotel === r.hotel && s.night >= r.from && s.night <= r.to).map((s) => s.id)
      await deleteStays(ids)
      const gone = new Set(ids)
      p.setStays((prev) => prev.filter((s) => !gone.has(s.id)))
    })

  const removeGuest = () =>
    run('delete', async () => {
      await deleteGuestAndPhoto(guest)
      p.setGuests((prev) => prev.filter((g) => g.id !== guest.id))
      p.setStays((prev) => prev.filter((s) => s.guest_id !== guest.id))
      if (guest.family_id && familySizes.get(guest.family_id) === 1) {
        p.setFamilies((prev) => prev.filter((f) => f.id !== guest.family_id))
      }
      p.onClose()
    })

  const label = 'block text-xs font-medium text-gray-600 mb-1'
  const section = 'space-y-2 border-t border-gray-100 pt-3'
  const heading = 'text-[11px] font-medium uppercase tracking-wide text-gray-400'
  const toggleCls = (on: boolean) => `rounded-full border px-3 py-1 text-xs ${on ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`

  return (
    <>
      <div className="fixed inset-0 z-30 bg-black/20" onClick={() => { if (!dirty) p.onClose() }} aria-hidden="true" />
      <aside role="dialog" aria-label={t('detailsFor', { name: guest.name })} className="fixed inset-y-0 right-0 z-40 w-full max-w-md 3xl:max-w-xl overflow-y-auto rounded-l-2xl border-l border-gray-200 bg-white p-5 shadow-xl">
        <div className="flex items-center gap-4">
          <Avatar name={guest.name} url={p.photoUrl} size={96} />
          <h2 className="min-w-0 flex-1 truncate text-lg font-semibold text-gray-900">{guest.name}</h2>
          <button type="button" onClick={p.onClose} className={btn} aria-label={t('closeDetails')}>{t('close')}</button>
        </div>
        {error && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

        <fieldset disabled={p.readOnly} className="m-0 mt-4 min-w-0 space-y-4 border-0 p-0">
          {/* Photo */}
          <div className="flex flex-wrap items-center gap-2" title={t('photoHelp')}>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null
                e.target.value = ''
                void choosePhoto(f)
              }}
            />
            <button type="button" onClick={() => fileInput.current?.click()} disabled={busy === 'photo'} className={btn}>
              {busy === 'photo' ? t('uploading') : guest.photo_path ? t('replacePhoto') : t('choosePhoto')}
            </button>
            {guest.photo_path && !confirmRemovePhoto && <button type="button" onClick={() => setConfirmRemovePhoto(true)} className={btn}>{t('remove')}</button>}
            {guest.photo_path && confirmRemovePhoto && (
              <>
                <button type="button" onClick={dropPhoto} disabled={busy === 'photo'} className={btn + ' !border-red-300 !text-red-700'}>{t('confirmRemove')}</button>
                <button type="button" onClick={() => setConfirmRemovePhoto(false)} className={btn}>{t('keep')}</button>
              </>
            )}
          </div>

          {/* Basics */}
          <div className={section}>
            <div>
              <label className={label} htmlFor="g-name">{t('name')}</label>
              <input id="g-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={input + ' w-full'} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" aria-pressed={vip} onClick={() => setVip(!vip)} className={toggleCls(vip)}>{vip && '✓ '}{t('vip')}</button>
              <button type="button" aria-pressed={speech} onClick={() => setSpeech(!speech)} className={toggleCls(speech)}>{speech && '✓ '}{t('givingSpeech')}</button>
            </div>
            <div>
              <label className={label} htmlFor="g-age">{t('age')}</label>
              <select id="g-age" value={age} onChange={(e) => setAge(e.target.value as DbAgeGroup)} className={input}>
                {(['adult', 'teen', 'child', 'baby'] as DbAgeGroup[]).map((k) => <option key={k} value={k}>{ageLabel(k, t)}</option>)}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="g-diet">{t('dietaryNeeds')}</label>
              <textarea id="g-diet" value={dietary} onChange={(e) => setDietary(e.target.value)} maxLength={500} rows={2} className={input + ' w-full'} placeholder={t('dietaryExample')} />
            </div>
            <div>
              <label className={label} htmlFor="g-notes">{t('notes')}</label>
              <textarea id="g-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className={input + ' w-full'} />
            </div>
          </div>

          {/* Family */}
          <div className={section}>
            <p className={heading} title={t('familyHelp')}>{t('family')}</p>
            {!creatingFamily ? (
              <select
                value={guest.family_id ?? ''}
                disabled={busy === 'family'}
                onChange={(e) => (e.target.value === '__new' ? startNewFamily() : void moveToFamily(e.target.value || null))}
                className={input + ' w-full'}
                aria-label={t('family')}
              >
                <option value="">{t('noFamily')}</option>
                {[...p.families].sort((a, b) => a.name.localeCompare(b.name)).map((f) => (
                  <option key={f.id} value={f.id}>{f.name} ({familySizes.get(f.id) ?? 0})</option>
                ))}
                <option value="__new">{t('newFamilyOption')}</option>
              </select>
            ) : (
              <div className="flex flex-wrap gap-2">
                <input value={familyName} onChange={(e) => setFamilyName(e.target.value)} maxLength={80} placeholder={t('familyName')} className={input + ' flex-1'} aria-label={t('newFamilyName')} />
                <button type="button" onClick={makeFamily} disabled={busy === 'family'} className={btnPrimary + ' !py-1 !text-xs'}>{t('create')}</button>
                <button type="button" onClick={() => setCreatingFamily(false)} className={btn}>{t('cancel')}</button>
              </div>
            )}
            {family && !renaming && (
              <button type="button" onClick={() => { setRenameValue(family.name); setRenaming(true) }} className="text-xs text-gray-500 underline hover:text-gray-900">{t('renameNamed', { name: family.name })}</button>
            )}
            {family && renaming && (
              <div className="flex flex-wrap gap-2">
                <input value={renameValue} onChange={(e) => setRenameValue(e.target.value)} maxLength={80} className={input + ' flex-1'} aria-label={t('renameFamily')} />
                <button type="button" onClick={doRename} disabled={busy === 'family'} className={btn}>{t('saveName')}</button>
                <button type="button" onClick={() => setRenaming(false)} className={btn}>{t('cancel')}</button>
              </div>
            )}
            {others.length > 0 && (
              <p className="text-xs text-gray-600">
                {t('alsoInFamily')}{' '}
                {others.map((o, i) => (
                  <span key={o.id}>
                    {i > 0 && ', '}
                    <button type="button" onClick={() => p.onSelect(o.id)} disabled={dirty} className="underline hover:text-gray-900 disabled:no-underline disabled:opacity-60">{o.name}</button>
                    {o.age_group !== 'adult' ? ` (${ageLabel(o.age_group, t).toLowerCase()})` : ''}
                  </span>
                ))}
              </p>
            )}
          </div>

          {/* Links */}
          <div className={section}>
            <p className={heading}>{t('links')}</p>
            {myLinks.length === 0 ? <p className="text-sm text-gray-500">{t('noLinks')}</p> : (
              <ul className="space-y-1">
                {myLinks.map((l) => (
                  <li key={l.linkId} className="flex items-center justify-between gap-2 text-sm text-gray-700">
                    <span>
                      {linkLabel(l.kind, '', t)}{' '}
                      <button type="button" onClick={() => p.onSelect(l.otherId)} disabled={dirty} className="underline hover:text-gray-900 disabled:no-underline disabled:opacity-60">{guestName(l.otherId)}</button>
                    </span>
                    {!p.readOnly && <button type="button" onClick={() => removeLink(l.linkId)} disabled={busy === 'link'} className={btn}>{t('remove')}</button>}
                  </li>
                ))}
              </ul>
            )}
            {!p.readOnly && (
              <div className="flex flex-wrap items-center gap-2">
                <select value={linkChoice} onChange={(e) => setLinkChoice(e.target.value as LinkChoice)} className={input} aria-label={t('linkType')}>
                  {(['partner', 'kidOf', 'parentOf', 'guestOf'] as LinkChoice[]).map((c) => <option key={c} value={c}>{t(`linkChoice_${c}`)}</option>)}
                </select>
                <select value={linkTarget} onChange={(e) => setLinkTarget(e.target.value)} className={input + ' min-w-0 flex-1'} aria-label={t('linkTo')}>
                  <option value="">{t('chooseGuest')}</option>
                  {[...p.guests].filter((x) => x.id !== guest.id).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <button type="button" onClick={addLink} disabled={busy === 'link' || !linkTarget} className={btn}>{t('add')}</button>
              </div>
            )}
          </div>

          {/* RSVP */}
          <div className={section}>
            <p className={heading}>{t('rsvp')}</p>
            {guest.invitation_status === 'rejected' && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 p-2 text-xs text-gray-700">
                <span>{t('rejectedHelp')}</span>
                {!p.readOnly && <button type="button" disabled={busy !== null} onClick={() => reject(false)} className={btn}>{t('undoReject')}</button>}
              </div>
            )}
            {guest.rsvp_needs_review && guest.invitation_status !== 'rejected' && (
              <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-2 text-xs text-blue-900">
                <ul className="list-disc space-y-0.5 pl-4">
                  {(guest.rsvp_review.length > 0 ? guest.rsvp_review : [{ reason: 'no_match' as const }]).map((r, i) => (
                    <li key={i}>
                      {r.reason === 'no_match' ? t('reviewNoMatch')
                        : r.reason === 'attendance_changed' ? t('reviewAttendance', { date: shortDate(r.on, locale), from: t(`rsvp_${r.from}`), to: t(`rsvp_${r.to}`) })
                        : r.reason === 'dietary_removed' ? t('reviewDietaryRemoved', { date: shortDate(r.on, locale) })
                        : t('reviewPlannerEdit', { date: shortDate(r.on, locale) })}
                    </li>
                  ))}
                </ul>
                {similar.length > 0 && (
                  <p>
                    {t('similarNames')}{' '}
                    {similar.map((o, i) => (
                      <span key={o.id}>
                        {i > 0 && ', '}
                        <button type="button" onClick={() => p.onSelect(o.id)} disabled={dirty} className="underline hover:text-blue-950 disabled:no-underline disabled:opacity-60">{o.name}</button>
                      </span>
                    ))}
                    . {t('similarNamesHelp')}
                  </p>
                )}
                {!p.readOnly && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy !== null} onClick={reviewed} className={btn}>{t('markReviewed')}</button>
                    {noMatch && <button type="button" disabled={busy !== null} onClick={() => reject(true)} className={btn}>{t('rejectPerson')}</button>}
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <select value={guest.rsvp_status ?? ''} onChange={(e) => changeRsvp(e.target.value)} disabled={busy !== null} className={input} aria-label={t('rsvpAnswer')}>
                <option value="">{t('pending')}</option>
                {RSVP_STATUSES.map((st) => <option key={st} value={st}>{t(`rsvp_${st}`)}</option>)}
              </select>
              <span className="text-xs text-gray-500">
                {guest.rsvp_at
                  ? t(guest.rsvp_source === 'link' ? 'answeredLink' : 'setByTeam', { date: shortDate(guest.rsvp_at.slice(0, 10), locale) })
                  : t('noAnswerYet')}
              </span>
            </div>
            {myVersions.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('answerHistory')}</p>
                <ul className="space-y-0.5 text-xs text-gray-600">
                  {myVersions.map((v, i) => (
                    <li key={v.id}>
                      <span className={i === 0 ? 'font-medium text-gray-800' : ''}>
                        {shortDate(v.created_at.slice(0, 10), locale)} · {v.rsvp_status ? t(`rsvp_${v.rsvp_status}`) : t('pending')}
                        {v.dietary ? ` · ${v.dietary}` : ''}
                      </span>
                      {v.source === 'planner' ? <span className="text-gray-400"> · {t('byTeam')}</span>
                        : v.entered_by_guest_id ? <span className="text-gray-400"> · {t('enteredBy', { name: guestName(v.entered_by_guest_id) })}</span> : null}
                      {i === 0 && <span className="text-gray-400"> · {t('current')}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Seats */}
          <div className={section}>
            <div className="flex items-baseline justify-between gap-2">
              <p className={heading}>{t('seat')}</p>
              <Link href={`/editor/${p.projectId}`} className="text-xs text-gray-500 hover:text-gray-900 hover:underline">{t('changeSeats')}</Link>
            </div>
            {p.seats.length > 0 ? (
              <ul className="text-sm text-gray-700">{p.seats.map((s, i) => <li key={i}>{seatLabel(s, true, t)}</li>)}</ul>
            ) : guest.rsvp_status === 'declined' ? (
              <p className="text-sm text-gray-500">{t('notAttendingDot')}</p>
            ) : guest.age_group === 'baby' ? (
              <p className="text-sm text-gray-500">{t('babiesNoSeat')}</p>
            ) : guest.seat_dismissed_at ? (
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-2 text-sm text-gray-700">
                <p>{t('noSeatNeededNote', { note: guest.seat_dismissed_note ?? '' })}</p>
                <button type="button" disabled={busy !== null} onClick={restoreFlag} className={btn + ' mt-1.5'}>{t('flagAgain')}</button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2" title={t('seatThemHelp')}>
                <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">{t('needsSeat')}</span>
                <input value={dismissNote} onChange={(e) => setDismissNote(e.target.value)} maxLength={300} placeholder={t('whyNoSeat')} aria-label={t('reasonNoSeat')} className={input + ' min-w-0 flex-1'} />
                <button type="button" disabled={busy !== null || !dismissNote.trim()} onClick={dismissFlag} className={btn}>{t('dismiss')}</button>
              </div>
            )}
          </div>

          {/* Hotel per night */}
          <div className={section}>
            <p className={heading}>{t('hotelPerNight')}</p>
            <p className="text-[11px] text-gray-400">{t('hotelNightHelp')}</p>
            {runs.length === 0 ? <p className="text-sm text-gray-500">{t('noStays')}</p> : (
              <ul className="space-y-1">
                {runs.map((r) => (
                  <li key={`${r.hotel}-${r.from}`} className="flex items-center justify-between gap-2 text-sm text-gray-700">
                    <span>{runLabel(r, locale)} <span className="text-gray-400">{t('nightsCount', { count: r.nights })}</span></span>
                    <button type="button" onClick={() => removeRun(r)} disabled={busy === 'stay'} className={btn}>{t('remove')}</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs text-gray-600">{t('firstNight')}<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={input + ' mt-1 block'} /></label>
              <label className="text-xs text-gray-600">{t('lastNight')}<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={input + ' mt-1 block'} /></label>
              <label className="min-w-[8rem] flex-1 text-xs text-gray-600">{t('hotel')}
                <input value={hotel} onChange={(e) => setHotel(e.target.value)} list="known-hotels" maxLength={120} className={input + ' mt-1 block w-full'} />
              </label>
              <datalist id="known-hotels">{knownHotels.map((h) => <option key={h} value={h} />)}</datalist>
              <button type="button" onClick={addStay} disabled={busy === 'stay'} className={btn}>{busy === 'stay' ? t('saving') : t('add')}</button>
            </div>
          </div>

          {/* Delete */}
          <div className={section}>
            {!confirmDelete ? (
              <button type="button" onClick={() => setConfirmDelete(true)} className="text-xs text-red-700 hover:underline">{t('deleteGuest')}</button>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
                <span>{t('deleteGuestConfirm', { name: guest.name })}</span>
                <button type="button" onClick={removeGuest} disabled={busy === 'delete'} className={btn + ' !border-red-300 !text-red-700'}>{t('yesDelete')}</button>
                <button type="button" onClick={() => setConfirmDelete(false)} className={btn}>{t('keep')}</button>
              </div>
            )}
          </div>
        </fieldset>

        {!p.readOnly && (
          <div className="sticky bottom-0 -mx-5 -mb-5 mt-5 flex items-center justify-between gap-3 border-t border-gray-100 bg-white px-5 py-3">
            <span className="text-xs text-amber-700">{dirty ? t('unsaved') : ''}</span>
            <button type="button" onClick={save} disabled={!dirty || busy === 'save'} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">
              {busy === 'save' ? t('saving') : t('saveChanges')}
            </button>
          </div>
        )}
      </aside>
    </>
  )
}
