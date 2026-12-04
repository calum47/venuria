'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { DbRoom } from '@/types/db'
import { removeRoomPhoto, uploadRoomPhoto } from '@/lib/supabase/queries'

type Props = {
  venueId: string
  room: DbRoom
  onSaved: (updated: DbRoom) => void
}

const MAX_BYTES = 8 * 1024 * 1024
const TYPES: Record<string, 'jpg' | 'png' | 'webp'> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/** Venue Manager: one photo per area, shown to planners when they choose which area is used for what. */
export default function RoomPhotoForm({ venueId, room, onSaved }: Props) {
  const t = useTranslations('Venue')
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const choose = async (file: File | undefined) => {
    if (!file) return
    const ext = TYPES[file.type]
    if (!ext) return setError(t('photoType'))
    if (file.size > MAX_BYTES) return setError(t('photoTooBig'))
    setBusy(true)
    setError(null)
    try {
      const url = await uploadRoomPhoto(venueId, room.id, file, ext)
      onSaved({ ...room, photo_url: url })
    } catch (err) {
      console.error('Room photo upload failed:', err)
      setError(t('photoFailed'))
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const remove = async () => {
    if (!room.photo_url) return
    setBusy(true)
    setError(null)
    try {
      await removeRoomPhoto(room.id, room.photo_url)
      onSaved({ ...room, photo_url: null })
    } catch (err) {
      console.error('Room photo removal failed:', err)
      setError(t('photoFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="h-24 w-32 flex-shrink-0 overflow-hidden rounded-lg bg-gray-100">
        {room.photo_url && (
          // eslint-disable-next-line @next/next/no-img-element -- public storage URL
          <img src={room.photo_url} alt="" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="space-y-2">
        <h2 className="text-base font-medium text-gray-900">{t('photoOf', { name: room.name })}</h2>
        <div className="flex items-center gap-2">
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => choose(e.target.files?.[0])} />
          <button type="button" disabled={busy} onClick={() => inputRef.current?.click()} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40">
            {busy ? t('photoUploading') : room.photo_url ? t('photoReplace') : t('photoUpload')}
          </button>
          {room.photo_url && (
            <button type="button" disabled={busy} onClick={remove} className="rounded-full border border-gray-200 px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-40">
              {t('photoRemove')}
            </button>
          )}
        </div>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
      </div>
    </section>
  )
}
