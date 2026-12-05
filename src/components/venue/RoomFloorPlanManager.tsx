'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { DbRoom } from '@/types/db'
import { createRoom, renameRoom } from '@/lib/supabase/queries'
import FloorPlanEditor from './FloorPlanEditor'
import RoomCapacityForm from './RoomCapacityForm'
import RoomPhotoForm from './RoomPhotoForm'
import StockManager from '@/components/stock/StockManager'
import AdminTabs from '@/app/admin/AdminTabs'

type Props = {
  venueId: string
  rooms: DbRoom[]
  /** Admin editing a venue that has no manager yet: areas only, no stock tab. */
  areasOnly?: boolean
}

export default function RoomFloorPlanManager({ venueId, rooms: initialRooms, areasOnly = false }: Props) {
  const t = useTranslations('Venue')
  const tc = useTranslations('Common')
  const [rooms, setRooms] = useState(initialRooms)
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(initialRooms[0]?.id ?? null)
  const [showNewRoomForm, setShowNewRoomForm] = useState(initialRooms.length === 0)
  const [newRoomName, setNewRoomName] = useState('')
  const [newRoomType, setNewRoomType] = useState<'indoor' | 'outdoor'>('indoor')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState('')
  const [savingName, setSavingName] = useState(false)

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) ?? null

  const handleRoomUpdated = (updated: DbRoom) => {
    setRooms((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
  }

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = renameValue.trim()
    if (!selectedRoom || !name) return
    if (name === selectedRoom.name) return setRenaming(false)
    setSavingName(true)
    setError(null)
    try {
      await renameRoom(selectedRoom.id, name)
      handleRoomUpdated({ ...selectedRoom, name })
      setRenaming(false)
    } catch {
      setError(t('renameRoomFailed'))
    } finally {
      setSavingName(false)
    }
  }

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newRoomName.trim()) return
    setCreating(true)
    setError(null)
    try {
      const room = await createRoom(venueId, newRoomName.trim(), newRoomType)
      setRooms((prev) => [...prev, room])
      setSelectedRoomId(room.id)
      setNewRoomName('')
      setShowNewRoomForm(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('createRoomFailed'))
    } finally {
      setCreating(false)
    }
  }

  const field = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-brand-400 focus:outline-none'
  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1 text-sm transition-colors ${on ? 'border-brand-300 bg-brand-50 font-medium text-brand-800' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`

  const rooms_tab = (
    <>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('roomLabel')}>
        {rooms.map((r) => (
          <button key={r.id} type="button" aria-pressed={r.id === selectedRoomId} onClick={() => { setSelectedRoomId(r.id); setRenaming(false) }} className={chip(r.id === selectedRoomId)}>
            {r.name}
          </button>
        ))}
        {selectedRoom && !renaming && (
          <button type="button" onClick={() => { setRenameValue(selectedRoom.name); setRenaming(true); setError(null) }} className="px-1 text-sm text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline">
            {t('renameRoom')}
          </button>
        )}
        {!showNewRoomForm && (
          <button type="button" onClick={() => setShowNewRoomForm(true)} className="rounded-full border border-dashed border-gray-300 px-3 py-1 text-sm text-gray-600 hover:bg-gray-50">
            {t('newRoom')}
          </button>
        )}
      </div>

      {selectedRoom && renaming && (
        <form onSubmit={handleRename} className="flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-1">
            <label htmlFor="rename-room" className="text-xs text-gray-500">{t('roomName')}</label>
            <input id="rename-room" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setRenaming(false)} maxLength={80} className={field} autoFocus />
          </div>
          <button type="submit" disabled={savingName || !renameValue.trim()} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40">
            {savingName ? tc('saving') : tc('save')}
          </button>
          <button type="button" onClick={() => setRenaming(false)} className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50">
            {tc('cancel')}
          </button>
        </form>
      )}

      {rooms.length === 0 && !showNewRoomForm && <p className="text-sm text-gray-500">{t('noRooms')}</p>}

      {showNewRoomForm && (
        <form onSubmit={handleCreateRoom} className="flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">{t('roomName')}</label>
            <input value={newRoomName} onChange={(e) => setNewRoomName(e.target.value)} placeholder={t('roomNamePlaceholder')} className={field} autoFocus />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-gray-500">{t('type')}</label>
            <select value={newRoomType} onChange={(e) => setNewRoomType(e.target.value as 'indoor' | 'outdoor')} className={field}>
              <option value="indoor">{t('indoor')}</option>
              <option value="outdoor">{t('outdoor')}</option>
            </select>
          </div>
          <button type="submit" disabled={creating || !newRoomName.trim()} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40">
            {creating ? tc('creating') : t('createRoom')}
          </button>
          {rooms.length > 0 && (
            <button type="button" onClick={() => setShowNewRoomForm(false)} className="rounded-full border border-gray-200 bg-white px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50">
              {tc('cancel')}
            </button>
          )}
        </form>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {selectedRoom && <RoomCapacityForm key={`cap-${selectedRoom.id}`} room={selectedRoom} onSaved={handleRoomUpdated} />}
      {selectedRoom && <RoomPhotoForm key={`photo-${selectedRoom.id}`} venueId={venueId} room={selectedRoom} onSaved={handleRoomUpdated} />}

      {selectedRoom && (
        <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div>
            <h2 className="text-base font-medium text-gray-900">{t('floorPlanRestrictedZones')}</h2>
            <details className="mt-1 text-xs text-gray-500">
              <summary className="cursor-pointer select-none hover:text-gray-800">ⓘ {t('howItWorks')}</summary>
              <p className="mt-1.5 max-w-2xl leading-relaxed">{t('floorPlanHelp')}</p>
            </details>
          </div>
          {/* key forces a remount on room switch so FloorPlanEditor's local draft
              state (boundary/obstacles/tool/calibration) resets cleanly — see the
              note at the top of that component. */}
          <FloorPlanEditor key={selectedRoom.id} venueId={venueId} room={selectedRoom} onRoomUpdated={handleRoomUpdated} />
        </section>
      )}
    </>
  )

  const stock_tab = (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-medium text-gray-900">{t('stockTitle')}</h2>
        <p className="mt-0.5 text-xs text-gray-500">{t('stockHelp')}</p>
      </div>
      <StockManager ownerType="venue" ownerId={venueId} />
    </section>
  )

  if (areasOnly) return <div className="space-y-5">{rooms_tab}</div>

  return (
    <AdminTabs
      tabs={[
        { key: 'rooms', label: t('tabRooms'), content: rooms_tab },
        { key: 'stock', label: t('tabStock'), content: stock_tab },
      ]}
    />
  )
}
