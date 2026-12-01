/**
 * Seats at tables, for the guest seat finder and the planner's live page. Pure.
 * Tables are numbered and chairs counted the same way as the PDF export (reading order; clockwise from 12 o'clock),
 * so a printed seating chart and the phone say the same thing. Chairs not attached to a table (ceremony rows) are ignored.
 */
import type { LayoutObject, Point2D } from '@/types'
import { chairsClockwise, tablesOfRoom } from './pdfExport/plan'
import type { PdfCatalogItem, PdfObject } from './pdfExport/types'

export type RawObject = {
  id: string
  room_id: string
  catalog_item_id: string
  position_x_cm: number
  position_y_cm: number
  rotation_deg: number
  extra_data: Record<string, unknown> | null
}
export type RawCatalog = Record<string, { name: string; category: string; width_cm: number; depth_cm: number }>
export type RawRoom = { id: string; name: string; polygon: Point2D[]; widthCm: number; depthCm: number }

export type ShapeRect = { x: number; y: number; w: number; d: number; rot: number; round: boolean }

export type ChairView = ShapeRect & { id: string; n: number; guestId: string | null; guestName: string | null }

export type TableView = {
  id: string
  roomId: string
  roomName: string
  /** The planner's own name for the table, or null → "Table {number}". */
  label: string | null
  /** Another table in the project has the same label, so the number is shown too: "Familia (8)". */
  labelRepeated: boolean
  number: number
  shape: ShapeRect
  chairs: ChairView[]
}

export type RoomMap = {
  roomId: string
  polygon: Point2D[]
  bounds: { minX: number; minY: number; w: number; h: number }
  tables: { id: string; label: string | null; labelRepeated: boolean; number: number; shape: ShapeRect; chairs: ShapeRect[] }[]
}

export type SeatIndex = {
  tables: TableView[]
  /** guestId → [tableId, chairId] for every chair at a table they are on. */
  seatsOf: Map<string, { tableId: string; chairId: string }[]>
  maps: Map<string, RoomMap>
}

function toObject(o: RawObject): PdfObject {
  const extra = o.extra_data ?? {}
  return {
    id: o.id,
    roomId: o.room_id,
    catalogItemId: o.catalog_item_id,
    positionCm: { x: o.position_x_cm, y: o.position_y_cm },
    rotationDeg: o.rotation_deg,
    quantity: 1,
    isChairFor: typeof extra.isChairFor === 'string' ? extra.isChairFor : undefined,
    tableLabel: typeof extra.tableLabel === 'string' ? extra.tableLabel : undefined,
  } as LayoutObject & { roomId: string }
}

function shapeOf(o: PdfObject, catalog: RawCatalog, fallback: number): ShapeRect {
  const c = catalog[o.catalogItemId]
  const w = c?.width_cm ?? fallback
  return { x: o.positionCm.x, y: o.positionCm.y, w, d: c?.depth_cm ?? fallback, rot: o.rotationDeg, round: /round/i.test(c?.name ?? '') }
}

/**
 * Every table with chairs, its chairs in seat order and who sits there. `guests` = the people whose names may be shown
 * (guests who declined or were turned down are left out, so their chair shows as empty).
 */
export function buildSeatIndex(
  raw: RawObject[],
  catalog: RawCatalog,
  rooms: RawRoom[],
  assignments: { guest_id: string; layout_object_id: string }[],
  guests: { id: string; name: string }[],
): SeatIndex {
  const objects = raw.map(toObject)
  const pdfCatalog: Record<string, PdfCatalogItem> = Object.fromEntries(
    Object.entries(catalog).map(([id, c]) => [id, { name: c.name, category: c.category, widthCm: c.width_cm, depthCm: c.depth_cm }]),
  )
  const nameOf = new Map(guests.map((g) => [g.id, g.name]))
  const sitter = new Map<string, string>()
  for (const a of assignments) if (nameOf.has(a.guest_id)) sitter.set(a.layout_object_id, a.guest_id)

  const tables: TableView[] = []
  const seatsOf = new Map<string, { tableId: string; chairId: string }[]>()
  const maps = new Map<string, RoomMap>()
  const roomIds = [...new Set(objects.map((o) => o.roomId))]

  for (const roomId of roomIds) {
    const room = rooms.find((r) => r.id === roomId)
    const roomTables = tablesOfRoom(roomId, objects, pdfCatalog)
    const mapTables: RoomMap['tables'] = []
    roomTables.forEach((table, i) => {
      const label = table.tableLabel?.trim() || null
      const shape = shapeOf(table, catalog, 100)
      const chairs = chairsClockwise(table, objects)
      // Chairs drawn on the room map too, so the couple and guests see which way each table faces.
      mapTables.push({ id: table.id, label, labelRepeated: false, number: i + 1, shape, chairs: chairs.map((c) => shapeOf(c, catalog, 45)) })
      if (chairs.length === 0) return
      const view: TableView = {
        id: table.id,
        roomId,
        roomName: room?.name ?? '',
        label,
        labelRepeated: false,
        number: i + 1,
        shape,
        chairs: chairs.map((c, k) => {
          const guestId = sitter.get(c.id) ?? null
          if (guestId) seatsOf.set(guestId, [...(seatsOf.get(guestId) ?? []), { tableId: table.id, chairId: c.id }])
          return { ...shapeOf(c, catalog, 45), id: c.id, n: k + 1, guestId, guestName: guestId ? nameOf.get(guestId) ?? null : null }
        }),
      }
      tables.push(view)
    })

    const pts: Point2D[] = room && room.polygon.length >= 3 ? [...room.polygon] : room ? [{ x: 0, y: 0 }, { x: room.widthCm, y: room.depthCm }] : []
    for (const t of mapTables) {
      for (const r of [t.shape, ...t.chairs]) pts.push({ x: r.x - r.w / 2, y: r.y - r.d / 2 }, { x: r.x + r.w / 2, y: r.y + r.d / 2 })
    }
    if (pts.length > 0) {
      const xs = pts.map((p) => p.x)
      const ys = pts.map((p) => p.y)
      const minX = Math.min(...xs)
      const minY = Math.min(...ys)
      maps.set(roomId, {
        roomId,
        polygon: room && room.polygon.length >= 3 ? room.polygon : [],
        bounds: { minX, minY, w: Math.max(1, Math.max(...xs) - minX), h: Math.max(1, Math.max(...ys) - minY) },
        tables: mapTables,
      })
    }
  }
  // A label used on more than one table (any room, ignoring case) gets its number shown as well.
  const key = (l: string | null) => l?.toLocaleLowerCase() ?? null
  const uses = new Map<string, number>()
  for (const m of maps.values()) for (const t of m.tables) { const k = key(t.label); if (k) uses.set(k, (uses.get(k) ?? 0) + 1) }
  const repeated = (l: string | null) => { const k = key(l); return !!k && (uses.get(k) ?? 0) > 1 }
  for (const m of maps.values()) for (const t of m.tables) t.labelRepeated = repeated(t.label)
  for (const t of tables) t.labelRepeated = repeated(t.label)
  return { tables, seatsOf, maps }
}

/** A table as guests and planners read it: the planner's name, "Familia (8)" when that name is used twice, or "Table 3". */
export function tableName(t: { label: string | null; labelRepeated?: boolean; number: number }, tableWord: string): string {
  if (!t.label) return tableWord.replace('{n}', String(t.number))
  return t.labelRepeated ? `${t.label} (${t.number})` : t.label
}
