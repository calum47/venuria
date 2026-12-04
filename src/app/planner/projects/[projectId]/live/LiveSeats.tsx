'use client'

import { useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { supabase } from '@/lib/supabase/client'
import { normalizeName } from '@/lib/rsvp'
import { buildSeatIndex, tableName, type ChairView, type RawCatalog, type RawObject, type RawRoom } from '@/lib/seatFinder'
import { RoomMiniMap, TableDrawing } from '@/components/rsvp/TableDrawing'

const chipCls = (on: boolean) => `rounded-full border px-3 py-1 text-xs ${on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`
const btn = 'rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const input = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-500 focus:outline-none'

type Guest = { id: string; name: string; rsvp_status: string | null; age_group?: string | null }
type Assignment = { guest_id: string; layout_object_id: string }

/** How seats are read and changed. Default: the planner's own session (RLS). The couple's area passes server actions. */
export type SeatApi = {
  move: (guestId: string, chairId: string) => Promise<void>
  unseat: (guestId: string, chairId: string) => Promise<void>
  reload: () => Promise<Assignment[] | null>
}
type Pending = { chair: ChairView; tableLabel: string; kind: 'move' | 'swap' | 'replace'; other: string | null }

/**
 * Seat changes on the day: pick a guest, pick a table, tap a chair. Taking a chair that is in use swaps the two guests
 * (or leaves the other without a seat when the guest had none in that room). Same seats as the 2D editor and the PDF.
 */
export default function LiveSeats({ projectId, canEdit, guests, initialAssignments, objects, catalog, rooms, api, showMap = false, variant = 'compact' }: {
  projectId: string
  api?: SeatApi
  /** Show the room from above beside the table (the couple's seating page). */
  showMap?: boolean
  /** 'wide': map and table side by side, tables tappable on the map, and a list of guests still without a seat (the couple's page). */
  variant?: 'compact' | 'wide'
  canEdit: boolean
  guests: Guest[]
  initialAssignments: { guest_id: string; layout_object_id: string }[]
  objects: RawObject[]
  catalog: RawCatalog
  rooms: RawRoom[]
}) {
  const t = useTranslations('DayOf')
  const [assignments, setAssignments] = useState(initialAssignments)
  const index = useMemo(() => buildSeatIndex(objects, catalog, rooms, assignments, guests), [objects, catalog, rooms, assignments, guests])
  const roomIds = [...new Set(index.tables.map((x) => x.roomId))]
  const [roomId, setRoomId] = useState<string | null>(roomIds[0] ?? null)
  const [tableId, setTableId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [guestId, setGuestId] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [showAllUnseated, setShowAllUnseated] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  const tables = index.tables.filter((x) => x.roomId === roomId)
  const table = tables.find((x) => x.id === tableId) ?? null
  const guest = guests.find((g) => g.id === guestId) ?? null
  const tWord = t('tableN', { n: '{n}' })
  const nameOfTable = (x: { label: string | null; labelRepeated?: boolean; number: number }) => tableName(x, tWord)
  const seatOf = (gid: string) => (index.seatsOf.get(gid) ?? []).map((s) => ({ ...s, table: index.tables.find((x) => x.id === s.tableId)! })).find((s) => s.table.roomId === roomId) ?? null
  const guestSeat = guest ? seatOf(guest.id) : null

  const matches = useMemo(() => {
    const q = normalizeName(query)
    if (!q) return []
    return guests.filter((g) => normalizeName(g.name).includes(q)).slice(0, 8)
  }, [query, guests])

  const plannerApi: SeatApi = {
    move: async (g, chair) => {
      const { error } = await supabase.rpc('planner_move_guest_seat', { p_guest: g, p_chair: chair })
      if (error) throw error
    },
    unseat: async (g, chair) => {
      const { error } = await supabase.from('seat_assignments').delete().eq('guest_id', g).eq('layout_object_id', chair)
      if (error) throw error
    },
    reload: async () => {
      const { data, error } = await supabase.from('seat_assignments').select('guest_id, layout_object_id').eq('project_id', projectId)
      return error ? null : data
    },
  }
  const seatApi = api ?? plannerApi
  const reload = async () => {
    const data = await seatApi.reload()
    if (data) setAssignments(data)
  }

  // Two taps: first a seated guest (their seat or their name), then the seat they should go to (this table or another).
  // Tapping the chosen guest's own seat again lets go of them.
  const pickChair = (chair: ChairView) => {
    setNote(null)
    if (!canEdit) return
    if (!guest) {
      if (!chair.guestId) return setNote({ ok: false, text: t('seatsPickGuest') })
      setGuestId(chair.guestId)
      setPending(null)
      return
    }
    if (chair.guestId === guest.id) {
      setGuestId(null)
      setPending(null)
      return
    }
    const label = table ? nameOfTable(table) : ''
    const kind = !chair.guestId ? 'move' : guestSeat ? 'swap' : 'replace'
    setPending({ chair, tableLabel: label, kind, other: chair.guestName })
  }

  const confirm = async () => {
    if (!pending || !guest) return
    setBusy(true)
    try {
      await seatApi.move(guest.id, pending.chair.id)
      await reload()
      setNote({ ok: true, text: t('doneMoved', { guest: guest.name, table: pending.tableLabel, n: pending.chair.n }) })
      setPending(null)
      setGuestId(null)
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : t('somethingWrong') })
    } finally {
      setBusy(false)
    }
  }

  const unseat = async () => {
    if (!guest || !guestSeat) return
    setBusy(true)
    try {
      await seatApi.unseat(guest.id, guestSeat.chairId)
      await reload()
      setNote({ ok: true, text: t('doneRemoved', { guest: guest.name }) })
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : t('somethingWrong') })
    } finally {
      setBusy(false)
    }
  }

  const wide = variant === 'wide'
  const roomName = rooms.find((r) => r.id === roomId)?.name ?? ''
  // Babies sit with a parent, so they are never listed as missing a seat (same rule as the guest list).
  const unseated = wide ? guests.filter((g) => g.age_group !== 'baby' && !seatOf(g.id)) : []
  const pickTable = (id: string) => {
    setTableId(id)
    setPending(null)
    if (wide && typeof window !== 'undefined' && window.innerWidth < 1024) panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const pickGuest = (id: string) => {
    setGuestId(id)
    setQuery('')
    setPending(null)
    setNote(null)
    const s = seatOf(id)
    if (s) setTableId(s.tableId)
  }

  const roomChips = roomIds.length > 1 && (
    <div className="flex flex-wrap gap-1.5" aria-label={t('seatsRoom')}>
      {roomIds.map((id) => (
        <button key={id} type="button" onClick={() => { setRoomId(id); setTableId(null); setPending(null) }} className={chipCls(id === roomId)}>
          {rooms.find((r) => r.id === id)?.name ?? '—'}
        </button>
      ))}
    </div>
  )

  const search = canEdit && (
    <div className="space-y-1.5">
      <input value={query} onChange={(e) => { setQuery(e.target.value); setNote(null) }} placeholder={t('seatsFindGuest')} aria-label={t('seatsFindGuest')} className={input} />
      {query.trim() && matches.length === 0 && <p className="text-xs text-gray-500">{t('seatsNoMatch')}</p>}
      {matches.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {matches.map((g) => (
            <button key={g.id} type="button" onClick={() => pickGuest(g.id)} className={chipCls(g.id === guestId)}>
              {g.name}
            </button>
          ))}
        </div>
      )}
      {!guest && <p className="text-xs text-gray-500">{t('seatsHowTo')}</p>}
      {guest && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg bg-brand-50 px-3 py-2 text-sm">
          <span className="font-medium text-gray-900">{guest.name}</span>
          <span className="text-gray-600">· {guestSeat ? t('seatsCurrent', { table: nameOfTable(guestSeat.table), n: guestSeat.table.chairs.find((c) => c.id === guestSeat.chairId)?.n ?? '?' }) : t('seatsNone')}</span>
          <span className="flex-1" />
          {guestSeat && <button type="button" disabled={busy} onClick={() => void unseat()} className="text-xs text-red-700 underline underline-offset-2">{t('removeSeat')}</button>}
          <button type="button" onClick={() => { setGuestId(null); setPending(null) }} className="text-xs text-gray-500 underline underline-offset-2">✕</button>
        </div>
      )}
    </div>
  )

  const UNSEATED_PREVIEW = 12
  const unseatedList = wide && canEdit && (
    <div className="space-y-1.5 border-t border-gray-100 pt-3">
      {unseated.length === 0 ? (
        <p className="text-xs text-gray-500">{t('seatsAllSeated')}</p>
      ) : (
        <>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{t('seatsUnseated', { count: unseated.length })}</p>
          <div className="flex flex-wrap gap-1.5">
            {(showAllUnseated ? unseated : unseated.slice(0, UNSEATED_PREVIEW)).map((g) => (
              <button key={g.id} type="button" onClick={() => pickGuest(g.id)} className={chipCls(g.id === guestId)}>
                {g.name}
              </button>
            ))}
            {unseated.length > UNSEATED_PREVIEW && (
              <button type="button" onClick={() => setShowAllUnseated((v) => !v)} className="px-2 py-1 text-xs text-brand-700 underline underline-offset-2">
                {showAllUnseated ? t('seatsShowLess') : t('seatsShowAll', { count: unseated.length })}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )

  const map = showMap && roomId && index.maps.get(roomId) && (
    <RoomMiniMap
      map={index.maps.get(roomId)!}
      highlightId={tableId ?? ''}
      ariaLabel={roomName}
      {...(wide ? { onPickTable: pickTable, className: 'mx-auto block h-auto max-h-[62vh] w-full' } : {})}
    />
  )

  const tableChips = (
    <div className="flex flex-wrap gap-1.5" aria-label={t('tableNames')}>
      {tables.map((x) => (
        <button key={x.id} type="button" onClick={() => pickTable(x.id)} className={chipCls(x.id === tableId)}>
          {nameOfTable(x)} <span className="opacity-60">{x.chairs.filter((c) => c.guestId).length}/{x.chairs.length}</span>
        </button>
      ))}
    </div>
  )

  const tablePanel = table && (
    <div className="space-y-3">
      {guest && canEdit && !pending && <p className="text-xs font-medium text-brand-800">{t('seatsPickChair', { guest: guest.name })}</p>}
      <TableDrawing table={table} label={table.label ?? String(table.number)} eyebrow={table.label ? undefined : t('tableN', { n: '' }).trim()} mineId={guestSeat?.chairId ?? null} selectedId={pending?.chair.id ?? null} onPick={pickChair} ariaLabel={nameOfTable(table)} />
      <ul className={`grid gap-1 ${wide ? 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2' : 'sm:grid-cols-2'}`}>
        {table.chairs.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => pickChair(c)}
              disabled={!canEdit}
              className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-sm ${pending?.chair.id === c.id ? 'border-brand-400 bg-brand-50' : 'border-gray-100 bg-white hover:bg-gray-50'}`}
            >
              <span className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${c.guestId && c.guestId === guestId ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-700'}`}>{c.n}</span>
              <span className={`truncate ${c.guestName ? 'text-gray-800' : 'text-gray-400'}`}>{c.guestName ?? t('emptyChair')}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )

  const pendingBox = pending && guest && (
    <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="alertdialog">
      <p>
        {pending.kind === 'move'
          ? t('confirmMove', { guest: guest.name, table: pending.tableLabel, n: pending.chair.n })
          : pending.kind === 'swap'
            ? t('confirmSwap', { guest: guest.name, other: pending.other ?? '' })
            : t('confirmReplace', { guest: guest.name, other: pending.other ?? '' })}
      </p>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => void confirm()} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{t('confirm')}</button>
        <button type="button" onClick={() => setPending(null)} className={btn}>{t('cancel')}</button>
      </div>
    </div>
  )
  const noteLine = note && <p role="status" className={`text-sm ${note.ok ? 'text-green-700' : 'text-red-700'}`}>{note.text}</p>

  if (wide) {
    if (roomIds.length === 0) return <p className="rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-500">{t('noTables')}</p>
    return (
      <section className="space-y-4">
        {roomChips}
        {canEdit && (
          <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4">
            {search}
            {unseatedList}
          </div>
        )}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start">
          <div className="space-y-4 rounded-2xl border border-gray-200 bg-white p-4">
            {map}
            {tableChips}
          </div>
          <div ref={panelRef} className="scroll-mt-20 space-y-3 rounded-2xl border border-gray-200 bg-white p-4 lg:sticky lg:top-[4.5rem]">
            {tablePanel || <p className="py-10 text-center text-sm text-gray-500">{t('seatsPickTable')}</p>}
            {pendingBox}
            {noteLine}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="space-y-3">
      {roomIds.length === 0 ? (
        <div className="space-y-2 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-2xl text-gray-900">{t('seatsTitle')}</h2>
          <p className="text-sm text-gray-500">{t('noTables')}</p>
        </div>
      ) : (
        <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-2xl text-gray-900">{t('seatsTitle')}</h2>
          {roomChips}
          {search}
          {map}
          {tableChips}
          {tablePanel}
          {pendingBox}
          {noteLine}
        </div>
      )}
    </section>
  )
}
