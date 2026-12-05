/**
 * Timetable helpers. Pure. Times are minutes from midnight of the block's day. A block may run past midnight, and may even
 * start after it ("+1", e.g. a bus at 00:30 kept on the wedding day): start up to 1799, end up to 1800 = 06:00 next day.
 */
import type { Tr } from '@/i18n/types'

export const MIN_PER_DAY = 1440
export const MAX_END_MIN = 1800
/** Latest start: a block starting the next day must start before 06:00. */
export const MAX_START_MIN = MAX_END_MIN - 1
export const DRAG_SNAP_MIN = 15
export const MIN_BLOCK_MIN = 15
export const DEFAULT_VISIBLE_FROM = 8 * 60
export const DEFAULT_VISIBLE_TO = 24 * 60

export type BlockLike = { id: string; start_min: number; end_min: number }

/** "18:30", or "02:00 (+1)" when past midnight. */
export function formatMin(min: number): string {
  const day = Math.floor(min / MIN_PER_DAY)
  const m = ((min % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY
  const hh = String(Math.floor(m / 60)).padStart(2, '0')
  const mm = String(m % 60).padStart(2, '0')
  return `${hh}:${mm}${day > 0 ? ` (+${day})` : ''}`
}

export function formatRange(start: number, end: number): string {
  return `${formatMin(start)} – ${formatMin(end)}`
}

export function durationLabel(start: number, end: number): string {
  const d = end - start
  const h = Math.floor(d / 60)
  const m = d % 60
  if (h === 0) return `${m} min`
  return m === 0 ? `${h} h` : `${h} h ${m} min`
}

/** Parses "18:30", "8:05", "18", "18.30", "6pm", "6:30 pm" → minutes from midnight (0–1439), or null. */
export function parseTime(input: string): number | null {
  const s = input.trim().toLowerCase().replace(/\./g, ':')
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(s)
  if (!m) return null
  let h = Number(m[1])
  const min = m[2] === undefined ? 0 : Number(m[2])
  if (min > 59) return null
  if (m[3]) {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (m[3] === 'pm' ? 12 : 0)
  } else if (h > 23) {
    return null
  }
  return h * 60 + min
}

export function snap(min: number, step = DRAG_SNAP_MIN): number {
  return Math.round(min / step) * step
}

/**
 * Validates a typed start/end. An end before the start belongs to the next day (22:00 → 02:00).
 * `startNextDay` ("+1"): the start itself is after midnight (00:30 → 1470), and so is the end.
 */
export function resolveTimes(
  startText: string,
  endText: string,
  t: Tr,
  startNextDay = false,
): { ok: true; start: number; end: number } | { ok: false; error: string } {
  const startClock = parseTime(startText)
  const endClock = parseTime(endText)
  if (startClock === null) return { ok: false, error: t('startInvalid') }
  if (endClock === null) return { ok: false, error: t('endInvalid') }
  if (endClock === startClock) return { ok: false, error: t('endAfterStart') }
  const start = startClock + (startNextDay ? MIN_PER_DAY : 0)
  if (start > MAX_START_MIN) return { ok: false, error: t('nextDayTooLate') }
  // An end before the start can only mean "after midnight".
  const end = (endClock > startClock ? endClock : endClock + MIN_PER_DAY) + (startNextDay ? MIN_PER_DAY : 0)
  if (end > MAX_END_MIN) return { ok: false, error: t('maxEnd') }
  if (end - start < 1) return { ok: false, error: t('endAfterStart') }
  return { ok: true, start, end }
}

/** Moves a block by `delta` minutes, keeping its length and staying within the day window. */
export function shiftBlock(start: number, end: number, delta: number): { start: number; end: number } {
  const len = end - start
  let s = start + delta
  s = Math.max(0, Math.min(s, MAX_END_MIN - len, MAX_START_MIN))
  return { start: s, end: s + len }
}

/** Changes only the end (bottom-handle resize). */
export function resizeEnd(start: number, end: number, delta: number): { start: number; end: number } {
  const e = Math.max(start + MIN_BLOCK_MIN, Math.min(end + delta, MAX_END_MIN))
  return { start, end: e }
}

/**
 * Lays overlapping blocks side by side: per block id, its column and how many columns its cluster needs.
 * `pinned` blocks (the ones guests see) get the left-most column to themselves wherever they are.
 */
export function layoutColumns<B extends BlockLike>(blocks: B[], pinned: (b: B) => boolean = () => false): Map<string, { col: number; cols: number }> {
  const sorted = [...blocks].sort((a, b) => a.start_min - b.start_min || b.end_min - a.end_min || a.id.localeCompare(b.id))
  const out = new Map<string, { col: number; cols: number }>()

  // Clusters: runs of blocks connected by overlaps.
  const clusters: B[][] = []
  let clusterEnd = -1
  for (const b of sorted) {
    if (clusters.length === 0 || b.start_min >= clusterEnd) {
      clusters.push([])
      clusterEnd = b.end_min
    }
    clusters[clusters.length - 1].push(b)
    clusterEnd = Math.max(clusterEnd, b.end_min)
  }

  for (const cluster of clusters) {
    const guests = cluster.filter(pinned)
    const order = [...guests, ...cluster.filter((b) => !pinned(b))]
    const colItems: B[][] = []
    const colOf = new Map<string, number>()
    for (const b of order) {
      // Where guests' items are, the first column is theirs alone: a lane that is easy to read down.
      const from = guests.length > 0 && !pinned(b) ? 1 : 0
      while (colItems.length < from) colItems.push([])
      let col = colItems.findIndex((items, i) => i >= from && items.every((x) => x.end_min <= b.start_min || b.end_min <= x.start_min))
      if (col === -1) {
        col = colItems.length
        colItems.push([])
      }
      colItems[col].push(b)
      colOf.set(b.id, col)
    }
    for (const b of cluster) out.set(b.id, { col: colOf.get(b.id)!, cols: colItems.length })
  }
  return out
}

export type Lane = { key: 'guests' | 'all'; kind: 'guests' | 'all' }
export type LanePlacement = { lane: number; col: number; cols: number }

/**
 * Two columns ("lanes") for a day: the items guests see, then everything else (every vendor, the team, no vendor) together.
 * Only lanes that have blocks are returned. Blocks that overlap inside a lane sit side by side within it.
 */
export function laneLayout<B extends BlockLike & { guest_visible?: boolean }>(blocks: B[]): { lanes: Lane[]; placement: Map<string, LanePlacement> } {
  const keyOf = (b: B): Lane['key'] => (b.guest_visible ? 'guests' : 'all')
  const present = new Set(blocks.map(keyOf))
  const lanes: Lane[] = []
  if (present.has('guests')) lanes.push({ key: 'guests', kind: 'guests' })
  if (present.has('all')) lanes.push({ key: 'all', kind: 'all' })

  const placement = new Map<string, LanePlacement>()
  lanes.forEach((lane, i) => {
    const cols = layoutColumns(blocks.filter((b) => keyOf(b) === lane.key))
    for (const [id, c] of cols) placement.set(id, { lane: i, col: c.col, cols: c.cols })
  })
  return { lanes, placement }
}

// ── Notes: one line per person, vendor names highlighted ───────────────────

/** Lines of `notes` that belong to `label` ("Ana: hair at 10", or just "Ana"). */
function isPersonLine(line: string, label: string): boolean {
  const l = line.trim().toLowerCase()
  const n = label.trim().toLowerCase()
  return n !== '' && (l === n || l.startsWith(`${n}:`))
}

/**
 * Keeps the notes in step with the activity's people: a person without a line gets "Name: " added at the end,
 * and the line of someone taken out is removed. Other lines are left as they are.
 */
export function syncNotesWithPeople(notes: string, before: string[], after: string[]): string {
  const removed = before.filter((b) => !after.some((a) => a.trim().toLowerCase() === b.trim().toLowerCase()))
  let lines = notes === '' ? [] : notes.split('\n')
  if (removed.length > 0) lines = lines.filter((line) => !removed.some((r) => isPersonLine(line, r)))
  for (const name of after) {
    if (!lines.some((line) => isPersonLine(line, name))) {
      // Fill an empty last line rather than leave a gap.
      if (lines.length > 0 && lines[lines.length - 1].trim() === '') lines[lines.length - 1] = `${name}: `
      else lines.push(`${name}: `)
    }
  }
  return lines.join('\n')
}

export type NoteSegment = { text: string; colour: string | null }

/** Splits text into plain parts and vendor names (any letter case, longest name first), each name with its vendor's colour. */
export function highlightVendors(text: string, vendors: { name: string; colour: string }[]): NoteSegment[] {
  const named = vendors.filter((v) => v.name.trim().length >= 2).sort((a, b) => b.name.length - a.name.length)
  if (named.length === 0 || text === '') return text === '' ? [] : [{ text, colour: null }]
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(named.map((v) => escape(v.name.trim())).join('|'), 'gi')
  const colourOf = new Map(named.map((v) => [v.name.trim().toLowerCase(), v.colour]))
  const out: NoteSegment[] = []
  let last = 0
  for (const m of text.matchAll(re)) {
    const i = m.index ?? 0
    // Whole words only: "Ana" should not light up inside "Anabel".
    const before = text[i - 1]
    const after = text[i + m[0].length]
    if ((before && /[\p{L}\p{N}]/u.test(before)) || (after && /[\p{L}\p{N}]/u.test(after))) continue
    if (i > last) out.push({ text: text.slice(last, i), colour: null })
    out.push({ text: m[0], colour: colourOf.get(m[0].toLowerCase()) ?? null })
    last = i + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last), colour: null })
  return out
}

/** Hour range the calendar shows: 08:00–24:00 by default, widened to fit every block. */
export function visibleRange(blocks: BlockLike[]): { from: number; to: number } {
  let from = DEFAULT_VISIBLE_FROM
  let to = DEFAULT_VISIBLE_TO
  for (const b of blocks) {
    from = Math.min(from, Math.floor(b.start_min / 60) * 60)
    to = Math.max(to, Math.ceil(b.end_min / 60) * 60)
  }
  return { from, to }
}

export function sortBlocks<B extends BlockLike>(blocks: B[]): B[] {
  return [...blocks].sort((a, b) => a.start_min - b.start_min || a.end_min - b.end_min || a.id.localeCompare(b.id))
}

/** Black or white text, whichever reads better on this background colour. */
export function readableText(hex: string): '#111827' | '#ffffff' {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return '#111827'
  const n = parseInt(m[1], 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  // Perceived brightness (ITU-R BT.601)
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111827' : '#ffffff'
}

/** "@handle" from "handle", "@handle" or an instagram.com URL; null when empty or unusable. */
export function instagramHandle(raw: string | null | undefined): string | null {
  if (!raw) return null
  let s = raw.trim()
  const url = /instagram\.com\/([A-Za-z0-9._]+)/i.exec(s)
  if (url) s = url[1]
  s = s.replace(/^@+/, '').replace(/\/+$/, '')
  if (!/^[A-Za-z0-9._]{1,30}$/.test(s)) return null
  return `@${s}`
}

export type VendorLike = {
  id: string
  name: string
  contact_name: string | null
  phone: string | null
  email: string | null
  instagram: string | null
}

export type RundownBlock = BlockLike & {
  title: string
  vendor_id: string | null
  person: string | null
  notes: string | null
  materials: string[]
  show_vendor: boolean
  show_contact: boolean
  show_instagram: boolean
}

export type RundownRow<B extends RundownBlock> = {
  block: B
  vendorName: string | null
  /** Vendor contact lines (name, phone, email) — empty when the entry switches contact off or the vendor has none. The block's own "person in charge" is separate and always shown. */
  contact: string[]
  instagram: string | null
}

/** Run-down rows for one day. `vendorFilter` = vendor ids (empty/null = all); a block with no vendor shows only unfiltered. */
export function rundownRows<B extends RundownBlock>(
  blocks: B[],
  vendors: Map<string, VendorLike>,
  vendorFilter: ReadonlySet<string> | null,
  /** Block id -> vendors taking part in that activity (migration 086): such a block also matches those vendors' filter. */
  participantVendors?: ReadonlyMap<string, readonly string[]>,
): RundownRow<B>[] {
  const filtered = vendorFilter && vendorFilter.size > 0
  return sortBlocks(blocks)
    .filter((b) => !filtered || (b.vendor_id !== null && vendorFilter!.has(b.vendor_id)) || (participantVendors?.get(b.id) ?? []).some((id) => vendorFilter!.has(id)))
    .map((block) => {
      const v = block.vendor_id ? vendors.get(block.vendor_id) : undefined
      const contact: string[] = []
      if (v && block.show_contact) {
        if (v.contact_name?.trim()) contact.push(v.contact_name.trim())
        if (v.phone) contact.push(v.phone)
        if (v.email) contact.push(v.email)
      }
      return {
        block,
        vendorName: v && block.show_vendor ? v.name : null,
        contact,
        instagram: v && block.show_instagram ? instagramHandle(v.instagram) : null,
      }
    })
}

/** Same rule as the database (migration 081): a category whose name starts with "transport", any letter case. */
export function isTransportCategoryName(name: string | null | undefined): boolean {
  return !!name && name.trim().toLowerCase().startsWith('transport')
}

/** Whether items of this vendor count as transport (for checks made before the block is saved). */
export function isTransportVendor(vendorId: string | null | undefined, vendors: { id: string; category_id: string | null }[], categories: { id: string; name: string }[]): boolean {
  if (!vendorId) return false
  const catId = vendors.find((v) => v.id === vendorId)?.category_id
  return !!catId && isTransportCategoryName(categories.find((c) => c.id === catId)?.name)
}

// ── Activities (migration 086): a block with people in it ───────────────────

export type ParticipantLike = {
  id: string
  kind: 'vendor' | 'guest' | 'team_member'
  label: string
  full_activity: boolean
  start_min: number | null
  end_min: number | null
  position: number
}

/** The participant's own range inside the block, or the block's range for "Full activity". `shift` = minutes the block moved live. */
export function participantRange(p: ParticipantLike, block: BlockLike, shift = 0): { start: number; end: number; full: boolean } {
  if (p.full_activity || p.start_min === null || p.end_min === null) return { start: block.start_min, end: block.end_min, full: true }
  return { start: p.start_min + shift, end: p.end_min + shift, full: false }
}

const KIND_ORDER = { guest: 0, vendor: 1, team_member: 2 } as const

/** Guests first, then vendors, then the planner's team; each in the order they were added. */
export function sortParticipants<P extends ParticipantLike>(list: P[]): P[] {
  return [...list].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.position - b.position || a.label.localeCompare(b.label))
}

/**
 * Turns typed clock times into minutes inside the block ("21:00" → 1260). A time earlier than the block's start means
 * after midnight. Null when it can't be parsed or falls outside the block.
 */
export function resolveParticipantTimes(startText: string, endText: string, block: BlockLike): { start: number; end: number } | null {
  const s = parseTime(startText)
  const e = parseTime(endText)
  if (s === null || e === null) return null
  let start = s
  while (start < block.start_min) start += MIN_PER_DAY
  let end = e
  while (end <= start) end += MIN_PER_DAY
  if (start >= block.end_min || end > block.end_min) return null
  return { start, end }
}

/** "18:30" without a "(+1)" suffix, so it round-trips through parseTime. */
export function clockText(min: number): string {
  const m = ((min % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
