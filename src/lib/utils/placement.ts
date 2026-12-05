import { ObstacleShape, Point2D } from '@/types'
import { getRectCorners, validateFootprint } from './geometry'

/** One piece of a group being placed (a table, its chairs, a row of ceremony chairs…), as a rotated rectangle. */
export type PlacementRect = { center: Point2D; widthCm: number; depthCm: number; rotationDeg: number }

type Box = { minX: number; minY: number; maxX: number; maxY: number }

function boxOf(corners: Point2D[]): Box {
  const xs = corners.map((p) => p.x)
  const ys = corners.map((p) => p.y)
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
}

const boxesOverlap = (a: Box, b: Box) => a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY

/** Separating-axis test for two convex quads. Touching edges do not count as overlap. */
export function quadsOverlap(a: Point2D[], b: Point2D[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i]
      const p2 = poly[(i + 1) % poly.length]
      const nx = p2.y - p1.y
      const ny = p1.x - p2.x
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity
      for (const p of a) { const d = p.x * nx + p.y * ny; minA = Math.min(minA, d); maxA = Math.max(maxA, d) }
      for (const p of b) { const d = p.x * nx + p.y * ny; minB = Math.min(minB, d); maxB = Math.max(maxB, d) }
      if (maxA <= minB + 1e-6 || maxB <= minA + 1e-6) return false
    }
  }
  return true
}

/**
 * The nearest offset (cm) at which every rect of a group fits: inside the boundary, clear of obstacles and clear of the
 * furniture already in the area. Searches outward from `desired` (the offset the person asked for) in rings, so a drop
 * on top of a pillar or another table lands on the closest free spot. With `stepCm` set (snap to grid) only multiples of
 * the step are tried. null when nothing fits within `maxRadiusCm`.
 */
export function findClearOffset(opts: {
  rects: PlacementRect[]
  desired: Point2D
  boundary: Point2D[]
  obstacles: ObstacleShape[]
  occupied: PlacementRect[]
  maxRadiusCm: number
  stepCm?: number
}): Point2D | null {
  const { rects, desired, boundary, obstacles, maxRadiusCm } = opts
  if (rects.length === 0) return desired
  const localCorners = rects.map((r) => getRectCorners(r.center, r.widthCm, r.depthCm, r.rotationDeg))
  const localBoxes = localCorners.map(boxOf)
  const groupBox = localBoxes.reduce((acc, b) => ({
    minX: Math.min(acc.minX, b.minX), minY: Math.min(acc.minY, b.minY), maxX: Math.max(acc.maxX, b.maxX), maxY: Math.max(acc.maxY, b.maxY),
  }))
  const occupied = opts.occupied.map((o) => {
    const corners = getRectCorners(o.center, o.widthCm, o.depthCm, o.rotationDeg)
    return { corners, box: boxOf(corners) }
  })

  const fitsAt = (off: Point2D) => {
    const gb = { minX: groupBox.minX + off.x, minY: groupBox.minY + off.y, maxX: groupBox.maxX + off.x, maxY: groupBox.maxY + off.y }
    const near = occupied.filter((o) => boxesOverlap(o.box, gb))
    for (let i = 0; i < localCorners.length; i++) {
      const corners = localCorners[i].map((p) => ({ x: p.x + off.x, y: p.y + off.y }))
      if (!validateFootprint(corners, boundary, obstacles).valid) return false
      if (near.length === 0) continue
      const b = localBoxes[i]
      const box = { minX: b.minX + off.x, minY: b.minY + off.y, maxX: b.maxX + off.x, maxY: b.maxY + off.y }
      for (const o of near) if (boxesOverlap(o.box, box) && quadsOverlap(o.corners, corners)) return false
    }
    return true
  }

  const step = opts.stepCm && opts.stepCm > 0 ? opts.stepCm : 0
  const snap = (v: number) => (step ? Math.round(v / step) * step : v)
  const start = { x: snap(desired.x), y: snap(desired.y) }
  if (fitsAt(start)) return start

  // Rings of growing radius; finer near the start, coarser further away. Each ring is tried closest-angle-first.
  const tried = new Set<string>()
  let radius = 0
  while (radius < maxRadiusCm) {
    const ringStep = step || (radius < 300 ? 10 : 25)
    radius += ringStep
    const count = Math.max(8, Math.ceil((2 * Math.PI * radius) / ringStep))
    const candidates: Point2D[] = []
    for (let k = 0; k < count; k++) {
      const a = (2 * Math.PI * k) / count
      const c = { x: snap(start.x + radius * Math.cos(a)), y: snap(start.y + radius * Math.sin(a)) }
      const key = `${Math.round(c.x)},${Math.round(c.y)}`
      if (tried.has(key)) continue
      tried.add(key)
      candidates.push(c)
    }
    candidates.sort((p, q) => Math.hypot(p.x - desired.x, p.y - desired.y) - Math.hypot(q.x - desired.x, q.y - desired.y))
    for (const c of candidates) if (fitsAt(c)) return c
  }
  return null
}
