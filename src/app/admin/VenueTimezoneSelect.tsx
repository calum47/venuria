'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useTimezoneOptions } from '@/lib/timezones'
import { updateVenueTimezone } from './actions'

/** The venue's time zone (migration 071): every "now" for its projects (RSVP day view, live page) uses it. */
export default function VenueTimezoneSelect({ venueId, timezone }: { venueId: string; timezone: string }) {
  const t = useTranslations('Admin')
  const [value, setValue] = useState(timezone)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const options = useTimezoneOptions(timezone)

  const change = async (tz: string) => {
    setValue(tz)
    setState('saving')
    const r = await updateVenueTimezone(venueId, tz)
    setState(r.error ? 'error' : 'saved')
    if (r.error) setValue(timezone)
  }

  return (
    <label className="flex items-center gap-1.5 text-xs text-gray-500">
      <span className="sr-only">{t('timezone')}</span>
      <select value={value} onChange={(e) => void change(e.target.value)} disabled={state === 'saving'} title={t('timezone')} className="max-w-[11rem] rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-xs text-gray-700">
        {options.map((z) => <option key={z} value={z}>{z}</option>)}
      </select>
      {state === 'saved' && <span className="text-green-700" role="status">✓</span>}
      {state === 'error' && <span className="text-red-600" role="alert">!</span>}
    </label>
  )
}
