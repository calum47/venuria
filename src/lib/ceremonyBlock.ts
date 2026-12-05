/**
 * Ceremony blocks: rows of chairs around a front point (the altar), each row with its own seats left and right of the
 * aisle and its own curve. A block is just its chairs: every chair carries the block's settings and its own seat
 * (row, side, seat). There is no separate "block" object, so counts, stock and the PDF see ordinary chairs.
 *
 * Where the block is and how it is turned is never stored: it is worked out from any one of its chairs (the chair's
 * place in the block is known from the settings). So moving, rotating, copying or undoing the chairs keeps the block
 * consistent without extra bookkeeping.
 *
 * Block frame: the front marker is at (0, 0); rows lie behind it along +y and the chairs face it (−y).
 */
import type { CeremonyBlockConfig, CeremonySeat, LayoutObject, Point2D } from '@/types'
import { generateId } from '@/lib/utils/coordinates'
import { getRectCorners } from '@/lib/utils/geometry'
import { quadsOverlap } from '@/lib/utils/placement'

export const MAX_ROWS = 40
export const MAX_SEATS_PER_SIDE = 25
/** Arc length used to turn the curve slider into a radius: at curve 1, a seat this far from the middle is 90° round. */
const CURVE_REF_CM = 300

export type SeatSpot = { row: number; side: 'L' | 'R'; seat: number; x: number; y: number; rotationDeg: number }
export type Pose = { x: number; y: number; rotationDeg: number }

const keyOf = (s: { row: number; side: string; seat: number }) => `${s.row}:${s.side}:${s.seat}`

export function defaultBlock(rows: number, perRow: number, aisle: boolean, semicircle: boolean): CeremonyBlockConfig {
  const left = Math.ceil(perRow / 2)
  const right = perRow - left
  return {
    rows: Array.from({ length: rows }, () => ({ left, right })),
    curve: semicircle ? 0.6 : 0,
    aisleCm: aisle ? 150 : 0,
    rowGapCm: 45,
    seatGapCm: 10,
    frontCm: 250,
  }
}

/** Radius for a curve value; Infinity = straight. */
const radiusFor = (curve: number) => (curve <= 0.001 ? Infinity : CURVE_REF_CM / (Math.min(1, curve) * (Math.PI / 2)))

/** Every seat of the block in the block frame. */
export function seatSpots(cfg: CeremonyBlockConfig, chairWidthCm: number, chairDepthCm: number): SeatSpot[] {
  const pitch = chairWidthCm + cfg.seatGapCm
  const rowPitch = chairDepthCm + cfg.rowGapCm
  const inner = (cfg.aisleCm > 0 ? cfg.aisleCm : cfg.seatGapCm) / 2 + chairWidthCm / 2
  const r0 = radiusFor(cfg.curve)
  const out: SeatSpot[] = []
  cfg.rows.forEach((row, r) => {
    const dist = cfg.frontCm + r * rowPitch
    // Rows that follow the first row share its centre (concentric arcs); a row with its own curve bends on its own.
    const radius = row.curve === undefined ? (Number.isFinite(r0) ? r0 + r * rowPitch : Infinity) : radiusFor(row.curve)
    const place = (s: number) => {
      if (!Number.isFinite(radius)) return { x: s, y: dist, rotationDeg: 0 }
      const a = s / radius
      return { x: radius * Math.sin(a), y: dist - radius + radius * Math.cos(a), rotationDeg: (-a * 180) / Math.PI }
    }
    for (let k = 0; k < row.left; k++) out.push({ row: r, side: 'L', seat: k, ...place(-(inner + k * pitch)) })
    for (let k = 0; k < row.right; k++) out.push({ row: r, side: 'R', seat: k, ...place(inner + k * pitch) })
  })
  return out
}

const rotate = (p: Point2D, deg: number): Point2D => {
  const a = (deg * Math.PI) / 180
  return { x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) }
}

/** Where the block's front marker is and how the block is turned, from one of its chairs. */
export function poseOf(chair: LayoutObject, chairWidthCm: number, chairDepthCm: number): Pose | null {
  const c = chair.ceremony
  if (!c) return null
  const spot = seatSpots(c.block, chairWidthCm, chairDepthCm).find((s) => keyOf(s) === keyOf(c))
  if (!spot) return null
  const rotationDeg = chair.rotationDeg - spot.rotationDeg
  const r = rotate(spot, rotationDeg)
  return { x: chair.positionCm.x - r.x, y: chair.positionCm.y - r.y, rotationDeg }
}

/**
 * The block's chairs for new settings, at `pose`. A chair that still has a seat keeps its id (so guests seated on it stay
 * seated); new seats get new chairs; seats that went away are left out.
 */
export function buildBlockChairs(opts: {
  blockId: string
  cfg: CeremonyBlockConfig
  pose: Pose
  chairItemId: string
  chairWidthCm: number
  chairDepthCm: number
  existing?: LayoutObject[]
}): LayoutObject[] {
  const { blockId, cfg, pose, chairItemId, chairWidthCm, chairDepthCm } = opts
  const byKey = new Map((opts.existing ?? []).filter((o) => o.ceremony).map((o) => [keyOf(o.ceremony!), o]))
  return seatSpots(cfg, chairWidthCm, chairDepthCm).map((s) => {
    const r = rotate(s, pose.rotationDeg)
    const ceremony: CeremonySeat = { blockId, row: s.row, side: s.side, seat: s.seat, block: cfg }
    const prev = byKey.get(keyOf(s))
    return {
      ...(prev ?? { id: generateId(), catalogItemId: chairItemId, quantity: 1 }),
      positionCm: { x: pose.x + r.x, y: pose.y + r.y },
      rotationDeg: pose.rotationDeg + s.rotationDeg,
      ceremony,
    }
  })
}

/** Rows (index) whose chairs touch a chair of the row in front: a row bent much more than the one before it. */
export function touchingRows(cfg: CeremonyBlockConfig, chairWidthCm: number, chairDepthCm: number): number[] {
  const spots = seatSpots(cfg, chairWidthCm, chairDepthCm)
  const corners = (s: SeatSpot) => getRectCorners(s, chairWidthCm, chairDepthCm, s.rotationDeg)
  const out: number[] = []
  for (let r = 1; r < cfg.rows.length; r++) {
    const mine = spots.filter((s) => s.row === r).map(corners)
    const front = spots.filter((s) => s.row === r - 1).map(corners)
    if (mine.some((a) => front.some((b) => quadsOverlap(a, b)))) out.push(r)
  }
  return out
}

/** All chairs of a block, from the layout. */
export const blockChairs = (objects: LayoutObject[], blockId: string) => objects.filter((o) => o.ceremony?.blockId === blockId)

/** New block ids for pasted chairs, so a copy is its own block. */
export function remapBlockIds(objects: LayoutObject[]): LayoutObject[] {
  const map = new Map<string, string>()
  return objects.map((o) => {
    if (!o.ceremony) return o
    if (!map.has(o.ceremony.blockId)) map.set(o.ceremony.blockId, generateId())
    return { ...o, ceremony: { ...o.ceremony, blockId: map.get(o.ceremony.blockId)! } }
  })
}
