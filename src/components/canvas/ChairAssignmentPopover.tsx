'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useGuestStore } from '@/stores/guestStore'
import { assignSeat, unassignSeat, addGuest } from '@/lib/supabase/queries'

type Props = {
  chairId: string
  projectId: string
  roomId: string      // needed to enforce one seat per guest per room
  chairLabel: string
  /** The chair's rectangle in viewport pixels. Without it the popover is centred. */
  anchor?: { left: number; top: number; width: number; height: number } | null
  onClose: () => void
}

export default function ChairAssignmentPopover({ chairId, projectId, roomId, chairLabel, anchor, onClose }: Props) {
  const t = useTranslations('ChairAssign')
  const {
    guests,
    getGuestForChair,
    assignGuest,
    unassignGuest,
    isGuestSeatedInRoom,
    addGuest: addGuestLocal,
  } = useGuestStore()

  const [search, setSearch] = useState('')
  const [newName, setNewName] = useState('')
  const [isWorking, setIsWorking] = useState(false)

  // Open beside the chair (to its right, or to its left when there is no room), kept inside the window.
  const boxRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!anchor || !el) return
    const { width, height } = el.getBoundingClientRect()
    const gap = 12
    const margin = 8
    let left = anchor.left + anchor.width + gap
    if (left + width > window.innerWidth - margin) left = anchor.left - width - gap
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin))
    const top = Math.max(margin, Math.min(anchor.top + anchor.height / 2 - 40, window.innerHeight - height - margin))
    setPos({ top, left })
  }, [anchor])

  const assignedGuest = getGuestForChair(chairId)

  // Show guests who are NOT already seated in this room.
  // (Guests seated in a different room are still available here — that's intentional.)
  const availableGuests = guests.filter(
    (g) => g.id === assignedGuest?.id || !isGuestSeatedInRoom(g.id, roomId)
  )
  const filtered = availableGuests.filter((g) =>
    g.name.toLowerCase().includes(search.toLowerCase())
  )

  const handleAssign = async (guestId: string) => {
    setIsWorking(true)
    try {
      const assignment = await assignSeat(projectId, guestId, chairId, roomId)
      assignGuest({
        id: assignment.id,
        projectId,
        roomId,
        guestId,
        layoutObjectId: chairId,
      })
      onClose()
    } catch (err) {
      console.error('Failed to assign:', err)
    } finally {
      setIsWorking(false)
    }
  }

  const handleUnassign = async () => {
    if (!assignedGuest) return
    setIsWorking(true)
    try {
      await unassignSeat(assignedGuest.id)
      unassignGuest(assignedGuest.id)
      onClose()
    } catch (err) {
      console.error('Failed to unassign:', err)
    } finally {
      setIsWorking(false)
    }
  }

  const handleAddAndAssign = async () => {
    if (!newName.trim()) return
    setIsWorking(true)
    try {
      const guest = await addGuest(projectId, newName.trim())
      addGuestLocal(guest)
      const assignment = await assignSeat(projectId, guest.id, chairId, roomId)
      assignGuest({
        id: assignment.id,
        projectId,
        roomId,
        guestId: guest.id,
        layoutObjectId: chairId,
      })
      onClose()
    } catch (err) {
      console.error('Failed to add & assign:', err)
    } finally {
      setIsWorking(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50" onClick={onClose}>
      <div
        ref={boxRef}
        className="absolute bg-white rounded-xl shadow-2xl border border-gray-100 w-72 p-4 max-h-[calc(100vh-1rem)] overflow-y-auto"
        style={
          anchor
            ? { top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? 'visible' : 'hidden' }
            : { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }
        }
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-gray-800">{t('seat', { label: chairLabel })}</h3>
          <button onClick={onClose} className="text-gray-300 hover:text-gray-500 text-lg leading-none">✕</button>
        </div>

        {/* Currently assigned */}
        {assignedGuest ? (
          <div className="flex items-center justify-between bg-green-50 rounded-lg px-3 py-2 mb-3">
            <div>
              <p className="text-xs font-medium text-green-800">{assignedGuest.name}</p>
              {assignedGuest.notes && (
                <p className="text-[10px] text-green-500">{assignedGuest.notes}</p>
              )}
            </div>
            <button
              onClick={handleUnassign}
              disabled={isWorking}
              className="text-[10px] text-red-400 hover:text-red-600 transition-colors"
            >
              {t('remove')}
            </button>
          </div>
        ) : (
          <p className="text-xs text-gray-400 mb-3">{t('noGuest')}</p>
        )}

        {/* Search */}
        <input
          type="text"
          placeholder={t('search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
          className="w-full text-xs border border-gray-200 rounded-lg px-3 py-2 mb-2 focus:outline-none focus:ring-1 focus:ring-gray-300"
        />

        {/* Guest list */}
        <div className="max-h-40 overflow-y-auto mb-3 space-y-0.5">
          {filtered.length === 0 && (
            <p className="text-xs text-gray-400 text-center py-3">
              {guests.length === 0
                ? t('noGuestsYet')
                : t('allSeated')}
            </p>
          )}
          {filtered.map((guest) => (
            <button
              key={guest.id}
              onClick={() => handleAssign(guest.id)}
              disabled={isWorking}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <p className="text-xs font-medium text-gray-700">{guest.name}</p>
              {guest.notes && <p className="text-[10px] text-gray-400">{guest.notes}</p>}
            </button>
          ))}
        </div>

        {/* Add new & assign */}
        <div className="border-t border-gray-100 pt-3">
          <p className="text-[10px] text-gray-400 mb-2 uppercase tracking-wide">{t('addAssign')}</p>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder={t('guestName')}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleAddAndAssign() }}
              className="flex-1 text-xs border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-gray-300"
            />
            <button
              onClick={handleAddAndAssign}
              disabled={isWorking || !newName.trim()}
              className="text-xs bg-brand-600 text-white px-3 py-2 rounded-lg hover:bg-brand-700 disabled:opacity-40"
            >
              {t('add')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}