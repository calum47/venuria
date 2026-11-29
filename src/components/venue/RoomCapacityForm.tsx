'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import type { DbRoom } from '@/types/db'
import { updateRoomCapacity } from '@/lib/supabase/capacityQueries'

type Props = {
  room: DbRoom
  onSaved: (updated: DbRoom) => void
}

/** Venue Manager: how many people the room holds when set up seated, and when standing. */
export default function RoomCapacityForm({ room, onSaved }: Props) {
  const t = useTranslations('Venue')
  const tc = useTranslations('Common')
  const [seated, setSeated] = useState(room.capacity_seated?.toString() ?? '')
  const [standing, setStanding] = useState(room.capacity_standing?.toString() ?? '')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const parse = (v: string): number | null | undefined => {
    const x = v.trim()
    if (x === '') return null
    const n = Number(x)
    return Number.isInteger(n) && n >= 0 && n <= 100000 ? n : undefined
  }

  const save = async () => {
    const s = parse(seated)
    const st = parse(standing)
    if (s === undefined || st === undefined) return setMessage({ ok: false, text: t('capacityWholeNumbers') })
    setSaving(true)
    setMessage(null)
    try {
      await updateRoomCapacity(room.id, s, st)
      onSaved({ ...room, capacity_seated: s, capacity_standing: st })
      setMessage({ ok: true, text: t('capacitySaved') })
    } catch (err) {
      setMessage({ ok: false, text: err instanceof Error ? err.message : t('capacitySaveFailed') })
    } finally {
      setSaving(false)
    }
  }

  const field = 'w-28 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-brand-400 focus:outline-none'
  return (
    <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="text-base font-medium text-gray-900">{t('capacityOf', { name: room.name })}</h2>
        <p className="mt-0.5 text-xs text-gray-500">{t('capacityIntro')}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs text-gray-500">{t('seated')}</span>
          <input type="number" min="0" inputMode="numeric" value={seated} onChange={(e) => setSeated(e.target.value)} className={field} />
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-gray-500">{t('standing')}</span>
          <input type="number" min="0" inputMode="numeric" value={standing} onChange={(e) => setStanding(e.target.value)} className={field} />
        </label>
        <button onClick={save} disabled={saving} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40">
          {saving ? tc('saving') : t('saveCapacity')}
        </button>
        {message && <span role="status" className={`text-xs ${message.ok ? 'text-green-700' : 'text-red-600'}`}>{message.text}</span>}
      </div>
    </section>
  )
}
