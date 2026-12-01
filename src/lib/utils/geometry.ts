import { Point2D, ObstacleShape } from '@/types'

// ─── Point-in-shape tests ───────────────────────────────────────────────────

/** Ray-casting point-in-polygon. A point exactly on an edge counts as OUTSIDE (furniture can't sit on a wall). */
export function isPointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x
    const yi = polygon[i].y
    const xj = polygon[j].x
    const yj = polygon[j].y
    const intersects =
      yi > point.y !== yj > point.y &&
      point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi
    if (intersects) inside = !inside
  }
  return inside
}

export function isPointInCircle(point: Point2D, center: Point2D, radiusCm: number): boolean {
  const dx = point.x - center.x
  const dy = point.y - center.y
  return dx * dx + dy * dy <= radiusCm * radiusCm
}

/** Corners of a rotated rectangle, centred on `center`. Shared by rect obstacles and furniture footprints. */
export function getRectCorners(
  center: Point2D,
  widthCm: number,
  depthCm: number,
  rotationDeg: number,
): Point2D[] {
  const halfW = widthCm / 2
  const halfD = depthCm / 2
  const rad = (rotationDeg * Math.PI) / 180
  const cos = Math.cos(rad)
  const sin = Math.sin(rad)
  const local = [
    { x: -halfW, y: -halfD },
    { x: halfW, y: -halfD },
    { x: halfW, y: halfD },
    { x: -halfW, y: halfD },
  ]
  return local.map((p) => ({
    x: center.x + p.x * cos - p.y * sin,
    y: center.y + p.x * sin + p.y * cos,
  }))
}

export function isPointInObstacle(point: Point2D, obstacle: ObstacleShape): boolean {
  switch (obstacle.type) {
    case 'circle':
      return isPointInCircle(point, obstacle.center, obstacle.radiusCm)
    case 'rect':
      return isPointInPolygon(
        point,
        getRectCorners(obstacle.center, obstacle.widthCm, obstacle.depthCm, obstacle.rotationDeg),
      )
    case 'polygon':
      return isPointInPolygon(point, obstacle.points)
  }
}

// ─── Furniture footprint validation ─────────────────────────────────────────

/** Oriented footprint corners for a placed catalog item (table, chair, etc). */
export function getFootprintCorners(
  positionCm: Point2D,
  widthCm: number,
  depthCm: number,
  rotationDeg: number,
): Point2D[] {
  return getRectCorners(positionCm, widthCm, depthCm, rotationDeg)
}

function footprintCenter(footprint: Point2D[]): Point2D {
  const sum = footprint.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 })
  return { x: sum.x / footprint.length, y: sum.y / footprint.length }
}

/**
 * Validates a footprint against the room boundary and obstacles. An approximation: it checks the 4 corners plus the centre,
 * so it can miss an obstacle smaller than the furniture cutting through an edge; revisit with SAT if that bites.
 * With fewer than 3 boundary points (not traced yet) the boundary check is skipped; callers fall back to the bounding-box clamp.
 */
export function validateFootprint(
  footprint: Point2D[],
  boundaryPolygon: Point2D[],
  obstacles: ObstacleShape[],
): { valid: boolean; reason?: 'outside_boundary' | 'inside_obstacle' } {
  const center = footprintCenter(footprint)
  const checkPoints = [...footprint, center]

  if (boundaryPolygon.length >= 3) {
    for (const point of checkPoints) {
      if (!isPointInPolygon(point, boundaryPolygon)) {
        return { valid: false, reason: 'outside_boundary' }
      }
    }
  }

  for (const obstacle of obstacles) {
    for (const point of checkPoints) {
      if (isPointInObstacle(point, obstacle)) {
        return { valid: false, reason: 'inside_obstacle' }
      }
    }
  }

  return { valid: true }
}

/** Axis-aligned bounding box of a polygon — used to derive the cached bounding_box_width/depth_cm fallback columns whenever a boundary is saved. */
export function polygonBoundingBox(polygon: Point2D[]): {
  widthCm: number
  depthCm: number
  minX: number
  minY: number
} {
  if (polygon.length === 0) return { widthCm: 0, depthCm: 0, minX: 0, minY: 0 }
  const xs = polygon.map((p) => p.x)
  const ys = polygon.map((p) => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  return { widthCm: maxX - minX, depthCm: maxY - minY, minX, minY }
}

/** Euclidean distance in cm — used by the calibration tool to turn a drawn reference line into a cm-per-px ratio. */
export function distanceCm(a: Point2D, b: Point2D): number {
  return Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2)
}

/**
 * If `toCm` is invalid, binary-searches the line from `fromCm` (assumed valid) to `toCm` for the furthest valid point, so
 * the object slides up to a wall instead of snapping back. Approximate (the nearest valid point may not be on that line),
 * fine for mouse drags. If `fromCm` is itself invalid it is returned unchanged.
 */
export function findNearestValidAlongPath(
  fromCm: Point2D,
  toCm: Point2D,
  widthCm: number,
  depthCm: number,
  rotationDeg: number,
  boundaryPolygon: Point2D[],
  obstacles: ObstacleShape[],
  iterations = 14,
): Point2D {
  const isValidAt = (t: number) => {
    const p = { x: fromCm.x + (toCm.x - fromCm.x) * t, y: fromCm.y + (toCm.y - fromCm.y) * t }
    return validateFootprint(getRectCorners(p, widthCm, depthCm, rotationDeg), boundaryPolygon, obstacles).valid
  }
  if (!isValidAt(0)) return fromCm
  if (isValidAt(1)) return toCm
  let validT = 0
  let invalidT = 1
  for (let i = 0; i < iterations; i++) {
    const midT = (validT + invalidT) / 2
    if (isValidAt(midT)) validT = midT
    else invalidT = midT
  }
  return { x: fromCm.x + (toCm.x - fromCm.x) * validT, y: fromCm.y + (toCm.y - fromCm.y) * validT }
}

/** Area of a simple polygon in cm² (shoelace). Order-independent sign; returns absolute value. */
export function polygonAreaCm2(polygon: Point2D[]): number {
  if (polygon.length < 3) return 0
  let twice = 0
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]
    const b = polygon[(i + 1) % polygon.length]
    twice += a.x * b.y - b.x * a.y
  }
  return Math.abs(twice) / 2
}

/** Area of any ObstacleShape in cm². */
export function obstacleAreaCm2(shape: ObstacleShape): number {
  if (shape.type === 'rect') return shape.widthCm * shape.depthCm
  if (shape.type === 'circle') return Math.PI * shape.radiusCm * shape.radiusCm
  return polygonAreaCm2(shape.points)
}
