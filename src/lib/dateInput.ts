import { isIsoDate } from '@/lib/projectDates'

/** '2027-05-21' → '21/05/2027'. Anything that is not a valid ISO date → ''. */
export function isoToDisplay(iso: string): string {
  if (!isIsoDate(iso)) return ''
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** Typed date (day first: 21/05/2027, 1/5/2027, 21-05-2027, 21.05.2027) → ISO, or '' if incomplete or not real. Two-digit years are rejected. */
export function displayToIso(text: string): string {
  const m = /^\s*(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\s*$/.exec(text)
  if (!m) return ''
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return isIsoDate(iso) ? iso : ''
}
