/** Time zones offered for a venue: the likely ones first, then every zone the browser knows. */
export const COMMON_TIMEZONES = [
  'Europe/Madrid',
  'Atlantic/Canary',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Paris',
  'Europe/Rome',
  'Europe/Berlin',
  'Europe/Amsterdam',
  'Europe/Brussels',
  'Europe/Zurich',
  'Europe/Athens',
]

export function timezoneOptions(): string[] {
  const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone') ?? []
  return [...COMMON_TIMEZONES, ...all.filter((z) => !COMMON_TIMEZONES.includes(z))]
}

import { useSyncExternalStore } from 'react'

let fullList: string[] | null = null
const noSubscribe = () => () => {}

/** The list for a <select>: the common zones on the server and during hydration (no mismatch), the full list in the browser. */
export function useTimezoneOptions(current?: string): string[] {
  const list = useSyncExternalStore(noSubscribe, () => (fullList ??= timezoneOptions()), () => COMMON_TIMEZONES)
  return current && !list.includes(current) ? [current, ...list] : list
}
