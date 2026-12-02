import type { jsPDF } from 'jspdf'
import type { ObstacleShape, Point2D, ProjectZone } from '@/types'
import { zoneLabelAnchor } from '@/lib/zones'
import { pdfText } from './text'
import type { PdfCatalogItem, PdfObject, PdfRoom } from './types'
import type { Tr } from '@/i18n/types'

type Box = { x: number; y: number; w: number; h: number }

function hexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [99, 102, 241]
}

function rotatedRect(c: Point2D, w: number, d: number, deg: number): Point2D[] {
  const r = (deg * Math.PI) / 180
  const cos = Math.cos(r)
  const sin = Math.sin(r)
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ].map(([x, y]) => ({ x: c.x + x * cos - y * sin, y: c.y + x * sin + y * cos }))
}

export function isTable(o: PdfObject, catalog: Record<string, PdfCatalogItem>): boolean {
  return !o.isChairFor && catalog[o.catalogItemId]?.category === 'tables'
}

/** Tables of a room in a stable reading order; the index is the table's number. */
export function tablesOfRoom(roomId: string, objects: PdfObject[], catalog: Record<string, PdfCatalogItem>): PdfObject[] {
  return objects
    .filter((o) => o.roomId === roomId && isTable(o, catalog))
    .sort((a, b) => Math.round(a.positionCm.y / 100) - Math.round(b.positionCm.y / 100) || a.positionCm.x - b.positionCm.x)
}

export function tableHeading(o: PdfObject, index: number, t: Tr): string {
  return o.tableLabel?.trim() ? pdfText(o.tableLabel.trim()) : t('table', { n: index + 1 })
}

function shapePoints(shape: ObstacleShape): Point2D[] | null {
  if (shape.type === 'rect') return rotatedRect(shape.center, shape.widthCm, shape.depthCm, shape.rotationDeg)
  if (shape.type === 'polygon') return shape.points
  return null
}

export function roomBounds(room: PdfRoom, objects: PdfObject[]) {
  const pts: Point2D[] =
    room.polygon.length >= 3
      ? [...room.polygon]
      : [
          { x: 0, y: 0 },
          { x: room.widthCm, y: room.depthCm },
        ]
  // Objects can sit outside the traced boundary; never cut them off.
  for (const o of objects) pts.push(o.positionCm)
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { minX, minY, w: Math.max(1, Math.max(...xs) - minX), h: Math.max(1, Math.max(...ys) - minY) }
}

function withOpacity(doc: jsPDF, opacity: number, fn: () => void) {
  doc.saveGraphicsState()
  doc.setGState(new (doc as unknown as { GState: new (o: { opacity: number }) => unknown }).GState({ opacity }) as never)
  fn()
  doc.restoreGraphicsState()
}

/** Draws one room as vectors in `box`, following the editor's conventions (cm, centre + rotation, "round" in the name = circle, chairs separate). Pure. */
export function drawPlan(
  doc: jsPDF,
  room: PdfRoom,
  roomObjects: PdfObject[],
  catalog: Record<string, PdfCatalogItem>,
  zones: ProjectZone[],
  box: Box,
  font = 'helvetica',
) {
  const b = roomBounds(room, roomObjects)
  const s = Math.min(box.w / b.w, box.h / b.h)
  const ox = box.x + (box.w - b.w * s) / 2
  const oy = box.y
  const tx = (x: number) => ox + (x - b.minX) * s
  const ty = (y: number) => oy + (y - b.minY) * s

  const poly = (pts: Point2D[], style: string) => {
    const p = pts.map((q) => [tx(q.x), ty(q.y)] as [number, number])
    const rel: [number, number][] = []
    for (let i = 1; i < p.length; i++) rel.push([p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]])
    doc.lines(rel, p[0][0], p[0][1], [1, 1], style, true)
  }
  const shape = (sh: ObstacleShape, style: string) => {
    if (sh.type === 'circle') doc.circle(tx(sh.center.x), ty(sh.center.y), sh.radiusCm * s, style)
    else {
      const pts = shapePoints(sh)
      if (pts && pts.length >= 3) poly(pts, style)
    }
  }

  // Floor
  doc.setLineWidth(1)
  doc.setDrawColor(50, 50, 52)
  doc.setFillColor(251, 250, 247)
  if (room.polygon.length >= 3) poly(room.polygon, 'FD')
  else doc.rect(tx(0), ty(0), room.widthCm * s, room.depthCm * s, 'FD')

  // Zones (translucent fill, solid outline)
  for (const z of zones) {
    const [r, g, bl] = hexRgb(z.color)
    doc.setFillColor(r, g, bl)
    doc.setDrawColor(r, g, bl)
    doc.setLineWidth(0.6)
    withOpacity(doc, 0.28, () => shape(z.shape, 'F'))
    shape(z.shape, 'S')
  }

  // Obstacles
  doc.setFillColor(190, 190, 190)
  doc.setDrawColor(110, 110, 110)
  doc.setLineWidth(0.4)
  for (const ob of room.obstacles) shape(ob, 'FD')

  // Chairs first so tables draw on top
  doc.setLineWidth(0.3)
  for (const o of roomObjects) {
    const item = catalog[o.catalogItemId]
    if (!o.isChairFor && item?.category !== 'chairs') continue
    doc.setFillColor(205, 215, 235)
    doc.setDrawColor(90, 105, 140)
    poly(rotatedRect(o.positionCm, item?.widthCm ?? 45, item?.depthCm ?? 45, o.rotationDeg), 'FD')
  }

  // Tables + decorations
  const tables = tablesOfRoom(room.id, roomObjects, catalog)
  const tableIndex = new Map(tables.map((t, i) => [t.id, i]))
  for (const o of roomObjects) {
    const item = catalog[o.catalogItemId]
    if (o.isChairFor || item?.category === 'chairs') continue
    const w = item?.widthCm ?? 100
    const d = item?.depthCm ?? 100
    const table = item?.category === 'tables'
    doc.setLineWidth(0.5)
    if (table) {
      doc.setFillColor(255, 255, 255)
      doc.setDrawColor(40, 40, 40)
    } else {
      doc.setFillColor(238, 232, 220)
      doc.setDrawColor(150, 135, 105)
    }
    if (table && /round/i.test(item?.name ?? '')) doc.circle(tx(o.positionCm.x), ty(o.positionCm.y), (w / 2) * s, 'FD')
    else poly(rotatedRect(o.positionCm, w, d, o.rotationDeg), 'FD')

    const idx = tableIndex.get(o.id)
    const label = table ? (o.tableLabel?.trim() ? o.tableLabel.trim() : String((idx ?? 0) + 1)) : (item?.name ?? '')
    if (label) {
      const fit = Math.max(w, d) * s
      doc.setFont(font, table ? 'bold' : 'normal')
      doc.setFontSize(table ? 7 : 5.5)
      doc.setTextColor(30, 30, 30)
      let t = pdfText(label)
      while (t.length > 1 && doc.getTextWidth(t) > Math.max(fit, 14)) t = t.slice(0, -1)
      doc.text(t, tx(o.positionCm.x), ty(o.positionCm.y), { align: 'center', baseline: 'middle' })
    }
  }

  // Zone names last, on top
  doc.setFont(font, 'bold')
  doc.setFontSize(7)
  for (const z of zones) {
    const a = zoneLabelAnchor(z.shape)
    const [r, g, bl] = hexRgb(z.color)
    doc.setTextColor(Math.floor(r * 0.5), Math.floor(g * 0.5), Math.floor(bl * 0.5))
    doc.text(pdfText(z.name), tx(a.x), ty(a.y) - 8, { align: 'center' })
  }
  doc.setTextColor(0, 0, 0)
  doc.setDrawColor(0, 0, 0)

  // Scale bar (1 m or 5 m depending on size): two black/white halves with end ticks, like a map.
  const barCm = b.w > 2500 ? 500 : 100
  const barPt = barCm * s
  const barY = oy + b.h * s + 12
  const half = barPt / 2
  doc.setLineWidth(0.5)
  doc.setDrawColor(40, 40, 40)
  doc.setFillColor(40, 40, 40)
  doc.rect(box.x, barY, half, 3, 'FD')
  doc.setFillColor(255, 255, 255)
  doc.rect(box.x + half, barY, half, 3, 'FD')
  doc.setFont(font, 'normal')
  doc.setFontSize(6.5)
  doc.setTextColor(80, 80, 80)
  doc.text('0', box.x, barY + 10, { align: 'center' })
  doc.text(`${barCm / 100} m`, box.x + barPt, barY + 10, { align: 'center' })
  doc.setTextColor(0, 0, 0)
}

/** Chairs of one table, numbered clockwise starting from the top (12 o'clock) so the numbers read naturally round the table. */
export function chairsClockwise(table: PdfObject, objects: PdfObject[]): PdfObject[] {
  const angle = (o: PdfObject) => {
    const a = Math.atan2(o.positionCm.y - table.positionCm.y, o.positionCm.x - table.positionCm.x) + Math.PI / 2 // 0 = straight up
    return ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  }
  return objects.filter((o) => o.isChairFor === table.id).sort((a, b) => angle(a) - angle(b))
}

export type SeatState = 'empty' | 'seated' | 'vip'

/** Draws one table with its chairs, zoomed to `box`. Chair `i` is numbered i + 1. Empty = white, seated = accent tint, VIP = solid accent. */
export function drawTableCloseup(
  doc: jsPDF,
  table: PdfObject,
  chairs: PdfObject[],
  states: SeatState[],
  catalog: Record<string, PdfCatalogItem>,
  box: Box,
  label: string,
  accent: [number, number, number],
  font = 'helvetica',
) {
  const item = catalog[table.catalogItemId]
  const w = item?.widthCm ?? 100
  const d = item?.depthCm ?? 100
  const round = /round/i.test(item?.name ?? '')
  const tableShape = round ? null : rotatedRect(table.positionCm, w, d, table.rotationDeg)
  const chairShapes = chairs.map((c) => {
    const ci = catalog[c.catalogItemId]
    return rotatedRect(c.positionCm, ci?.widthCm ?? 45, ci?.depthCm ?? 45, c.rotationDeg)
  })
  const pts: Point2D[] = [...chairShapes.flat(), ...(tableShape ?? [])]
  if (round) pts.push({ x: table.positionCm.x - w / 2, y: table.positionCm.y - w / 2 }, { x: table.positionCm.x + w / 2, y: table.positionCm.y + w / 2 })
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const bw = Math.max(1, Math.max(...xs) - minX)
  const bh = Math.max(1, Math.max(...ys) - minY)
  const s = Math.min(box.w / bw, box.h / bh)
  const ox = box.x + (box.w - bw * s) / 2
  const oy = box.y + (box.h - bh * s) / 2
  const tx = (x: number) => ox + (x - minX) * s
  const ty = (y: number) => oy + (y - minY) * s
  const poly = (shape: Point2D[], style: string) => {
    const p = shape.map((q) => [tx(q.x), ty(q.y)] as [number, number])
    const rel: [number, number][] = []
    for (let i = 1; i < p.length; i++) rel.push([p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]])
    doc.lines(rel, p[0][0], p[0][1], [1, 1], style, true)
  }

  // Chairs first, so a table's edge always sits on top of them.
  const tint: [number, number, number] = [Math.round(accent[0] + (255 - accent[0]) * 0.82), Math.round(accent[1] + (255 - accent[1]) * 0.82), Math.round(accent[2] + (255 - accent[2]) * 0.82)]
  const seatFont = Math.min(10, Math.max(6.5, 45 * s * 0.5))
  chairShapes.forEach((shape, i) => {
    doc.setLineWidth(0.6)
    doc.setDrawColor(...(states[i] === 'empty' ? ([150, 150, 155] as [number, number, number]) : accent))
    if (states[i] === 'vip') doc.setFillColor(...accent)
    else if (states[i] === 'seated') doc.setFillColor(...tint)
    else doc.setFillColor(255, 255, 255)
    poly(shape, 'FD')
    doc.setFont(font, 'bold')
    doc.setFontSize(seatFont)
    doc.setTextColor(...(states[i] === 'vip' ? ([255, 255, 255] as [number, number, number]) : ([30, 30, 30] as [number, number, number])))
    doc.text(String(i + 1), tx(chairs[i].positionCm.x), ty(chairs[i].positionCm.y), { align: 'center', baseline: 'middle' })
  })

  doc.setLineWidth(0.8)
  doc.setDrawColor(40, 40, 40)
  doc.setFillColor(255, 255, 255)
  if (round) doc.circle(tx(table.positionCm.x), ty(table.positionCm.y), (w / 2) * s, 'FD')
  else if (tableShape) poly(tableShape, 'FD')
  // The name sits in the middle, wrapped to the table's width so a long name never runs over the chairs.
  const inner = Math.max(24, (round ? Math.min(w, d) * 0.78 : Math.max(w, d) * 0.85) * s)
  doc.setFont(font, 'bold')
  let size = Math.min(14, Math.max(7.5, (Math.min(w, d) * s) / 6))
  doc.setFontSize(size)
  let lines = doc.splitTextToSize(pdfText(label), inner) as string[]
  while ((lines.length > 2 || Math.max(...lines.map((l) => doc.getTextWidth(l))) > inner) && size > 6) {
    size -= 0.5
    doc.setFontSize(size)
    lines = doc.splitTextToSize(pdfText(label), inner) as string[]
  }
  doc.setTextColor(30, 30, 30)
  const pitch = size * 1.15
  lines.slice(0, 3).forEach((line, i, arr) => {
    doc.text(line, tx(table.positionCm.x), ty(table.positionCm.y) + (i - (arr.length - 1) / 2) * pitch, { align: 'center', baseline: 'middle' })
  })
  doc.setTextColor(0, 0, 0)
  doc.setDrawColor(0, 0, 0)
}
