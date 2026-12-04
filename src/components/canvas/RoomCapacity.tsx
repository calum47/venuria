'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import { supabase } from '@/lib/supabase/client'
import type { DbProjectRoomSetting, DbRoom } from '@/types/db'
import { acknowledgeOverLimit, getRoomSettings, setRoomMode } from '@/lib/supabase/capacityQueries'
import {
  capacityLimit,
  capacityLoad,
  capacityStatus,
  unitLabel,
  type CapacityMode,
} from '@/lib/capacity'

type Props = {
  projectId: string
  room: DbRoom | null
  /** Chairs placed in the room that is open right now. */
  chairsInRoom: number
  /** The project's guest total. */
  guestTotal: number
  /** Scene to assume while the project has no saved choice for this room. Falls back to seated. */
  defaultMode?: CapacityMode
}

/**
 * Area capacity in the editor:
 *  - the scene (Seated or Standing) defaults to `defaultMode`, else seated; no question is asked (Dec 2026),
 *  - toolbar "load / limit" badge with a way to change the scene,
 *  - over the venue limit: a warning, not a block. "Continue anyway" asks for a note (stored and logged);
 *    the warning returns if the room grows past what the note covered.
 * Only planner-team members who can edit the project can change anything.
 */
export default function RoomCapacity({ projectId, room, chairsInRoom, guestTotal, defaultMode }: Props) {
  const [settings, setSettings] = useState<DbProjectRoomSetting[] | null>(null)
  const [canEdit, setCanEdit] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([getRoomSettings(projectId), supabase.rpc('planner_can_access_project', { pid: projectId })])
      .then(([rows, access]) => {
        if (cancelled) return
        setSettings(rows)
        setCanEdit(access.data === true)
      })
      .catch((err) => !cancelled && console.error('Failed to load room capacity settings:', err))
    return () => { cancelled = true }
  }, [projectId])

  const setting = useMemo(() => settings?.find((s) => s.room_id === room?.id) ?? null, [settings, room?.id])

  const upsertLocal = useCallback((s: DbProjectRoomSetting) => {
    setSettings((prev) => [...(prev ?? []).filter((x) => x.room_id !== s.room_id), s])
  }, [])

  if (!room || settings === null) return null
  // key: switching rooms starts with a clean note / error state.
  return (
    <RoomCapacityBody
      key={room.id}
      projectId={projectId}
      room={room}
      setting={setting}
      canEdit={canEdit}
      onChanged={upsertLocal}
      chairsInRoom={chairsInRoom}
      guestTotal={guestTotal}
      defaultMode={defaultMode}
    />
  )
}

export function RoomCapacityBody({
  projectId,
  room,
  setting,
  canEdit,
  onChanged,
  chairsInRoom,
  guestTotal,
  defaultMode,
}: {
  projectId: string
  room: DbRoom
  setting: DbProjectRoomSetting | null
  canEdit: boolean
  onChanged: (s: DbProjectRoomSetting) => void
  chairsInRoom: number
  guestTotal: number
  defaultMode?: CapacityMode
}) {
  const tc = useTranslations('Capacity')
  const tip = useTranslations('Tips')
  const [error, setError] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const upsertLocal = onChanged

  const chooseMode = async (mode: CapacityMode) => {
    setBusy(true)
    setError(null)
    try {
      upsertLocal(await setRoomMode(projectId, room.id, mode))
    } catch (err) {
      setError(err instanceof Error ? err.message : tc('saveChoiceError'))
    } finally {
      setBusy(false)
    }
  }

  // No saved choice for this room yet: use the default (no question is asked any more; the toolbar select changes it).
  const mode: CapacityMode = setting?.mode ?? defaultMode ?? 'seated'
  const limit = capacityLimit(room, mode)
  const load = capacityLoad(mode, chairsInRoom, guestTotal)
  const status = capacityStatus(limit, load, setting?.override_load ?? null)

  const submitNote = async () => {
    const text = note.trim()
    if (!text) return setError(tc('noteRequired'))
    setBusy(true)
    setError(null)
    try {
      upsertLocal(await acknowledgeOverLimit(projectId, room.id, mode, text.slice(0, 300), load))
      setAsking(false)
      setNote('')
    } catch (err) {
      setError(err instanceof Error ? err.message : tc('saveNoteError'))
    } finally {
      setBusy(false)
    }
  }

  const tone =
    status.state === 'over' ? 'bg-red-50 text-red-700 border-red-200'
    : status.state === 'acknowledged' ? 'bg-amber-50 text-amber-700 border-amber-200'
    : status.state === 'near' ? 'bg-amber-50 text-amber-700 border-amber-200'
    : 'bg-gray-50 text-gray-600 border-gray-200'

  return (
    <>
      <span className="flex items-center gap-1.5">
        <span
          className={`rounded-md border px-2 py-1 text-xs ${tone}`}
          title={setting?.override_note ? tc('overAckTitle', { note: setting.override_note }) : undefined}
        >
          {limit === null
            ? tc('loadNoLimit', { load, unit: unitLabel(mode, load, tc) })
            : tc('loadOfLimit', { load, limit, unit: unitLabel(mode, limit, tc) })}
          {status.state === 'acknowledged' ? tc('overAckShort') : ''}
        </span>
        {canEdit && (
          <select
            value={mode}
            disabled={busy}
            onChange={(e) => {
              const next = e.target.value as CapacityMode
              if (next === mode) return
              if (setting?.override_note && !confirm(tc('changeSceneConfirm'))) return
              chooseMode(next)
            }}
            aria-label={tc('seatedOrStanding')}
            className="rounded-md border border-gray-200 bg-white px-1.5 py-1 text-xs text-gray-700"
          >
            <option value="seated">{tc('seated')}</option>
            <option value="standing">{tc('standing')}</option>
          </select>
        )}
        {canEdit && <InfoTip text={tip('editorCapacity')} />}
      </span>

      {status.state === 'over' && (
        <div role="alert" className="fixed left-1/2 top-14 z-40 w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 rounded-lg border border-red-200 bg-white p-3 shadow-lg">
          <p className="text-sm font-medium text-red-700">
            {tc('overLimitMsg', { room: room.name, mode: mode === 'seated' ? tc('modeSeatedLower') : tc('modeStandingLower'), load, unit: unitLabel(mode, load, tc), limit: limit ?? 0 })}
          </p>
          <p className="mt-0.5 text-xs text-gray-500">
            {mode === 'seated' ? tc('countedChairs') : tc('countedGuests')} {tc('warningNotBlock')}
          </p>
          {canEdit && !asking && (
            <button onClick={() => setAsking(true)} className="mt-2 rounded-lg border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">
              {tc('continueAnyway')}
            </button>
          )}
          {canEdit && asking && (
            <div className="mt-2 space-y-1.5">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={300}
                rows={2}
                autoFocus
                placeholder={tc('notePlaceholder')}
                className="w-full rounded-lg border border-gray-200 px-2 py-1 text-sm text-gray-900"
              />
              <div className="flex items-center gap-2">
                <button onClick={submitNote} disabled={busy} className="rounded-lg bg-brand-600 px-2.5 py-1 text-xs text-white disabled:opacity-40">{tc('saveNoteContinue')}</button>
                <button onClick={() => { setAsking(false); setError(null) }} className="text-xs text-gray-500">{tc('cancel')}</button>
              </div>
            </div>
          )}
          {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
        </div>
      )}
    </>
  )
}
