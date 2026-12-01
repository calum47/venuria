// ─── Shared ───────────────────────────────────────────────────────────────────

export type UserRole = 'client' | 'planner' | 'venue' | 'rental'

export type Point2D = {
  x: number
  y: number
}

// ─── Venue ────────────────────────────────────────────────────────────────────

export type Venue = {
  id: string
  name: string
  rooms: Room[]
  maxCapacityPersons: number
}

export type Room = {
  id: string
  venueId: string
  name: string
  type: 'indoor' | 'outdoor'
    // Traced wall boundary in cm (ordered polygon points): the room's shape once the venue manager traced it.
    // Furniture stays inside and can't sit on the wall line. Empty until traced; the editor then uses the boundingBox rectangle.
  floorPolygon: Point2D[]
  // Cached/derived fallback — bounding rect of floorPolygon once traced, or the
  // legacy manually-set rectangle for rooms that haven't uploaded a plan yet.
  boundingBox: {
    widthCm: number
    depthCm: number
  }
  // Pillars, columns, planters, etc — furniture must stay outside every one.
  obstacles: ObstacleShape[]
  // Reference floor-plan PNG uploaded by the venue manager, and its calibration.
  floorPlanImageUrl: string | null
  floorPlanImageWidthPx: number | null
  floorPlanImageHeightPx: number | null
  cmPerPx: number | null // real-world cm per image pixel; null until calibrated
  hotspots: Hotspot[]
}

// ─── Restricted zones (obstacles) ────────────────────────────────────────────
// Drawn by the venue manager to mark areas furniture can never occupy: pillars (circle/rect) or irregular fixtures (polygon).

export type ObstacleShape =
  | { id: string; type: 'rect'; label?: string; center: Point2D; widthCm: number; depthCm: number; rotationDeg: number }
  | { id: string; type: 'circle'; label?: string; center: Point2D; radiusCm: number }
  | { id: string; type: 'polygon'; label?: string; points: Point2D[] }

// ─── Zones ───────────────────────────────────────────────────────────────────
// A planner-drawn, named, coloured area on a room's canvas for one project (Dance Floor, Bar…). Reuses ObstacleShape:
// Auto-Arrange treats zones as obstacles, so "keep tables off the dance floor" is the same footprint check as a pillar.

export type ProjectZone = {
  id: string
  projectId: string
  roomId: string
  name: string
  color: string // hex from ZONE_PALETTE
  shape: ObstacleShape
  sortOrder: number
}

export type Hotspot = {
  id: string
  roomId: string
  positionCm: Point2D           // where camera stood in the room
  heightCm: number              // camera height off the floor
  equirectImageUrl: string      // the 360° photo
  fovDeg: number                // field of view
  linkedHotspotIds: string[]    // connected hotspots for walkthrough
}

// ─── Catalog ──────────────────────────────────────────────────────────────────

export type ItemOwner =
  | { type: 'venue'; venueId: string }
  | { type: 'rental'; companyId: string }

export type CatalogItem = {
  id: string
  name: string
  category: string
  ownedBy: ItemOwner
  dimensions: {
    widthCm: number
    depthCm: number
    heightCm: number
  }
  modelUrl: string              // GLTF/GLB file for 3D rendering
  imageUrl: string              // photo for catalog browsing
  pricePerUnit: number | null   // null if included with venue
}

// ─── Layout ───────────────────────────────────────────────────────────────────

export type ChairEdge = 'top' | 'bottom' | 'left' | 'right' | 'orbit'

export type ChairArrangement = 'all-sides' | 'long-only' | 'short-only'

export type ChairSides = {
  top: boolean
  bottom: boolean
  left: boolean
  right: boolean
}

export type LayoutObject = {
  id: string
  catalogItemId: string
  positionCm: Point2D
  rotationDeg: number
  quantity: number
  // Smart seating
  chairCount?: number
  chairCatalogItemId?: string
  chairIds?: string[]
  isChairFor?: string
  chairArrangement?: ChairArrangement
  chairEdge?: ChairEdge
  chairSides?: ChairSides
  mirrorEnabled?: boolean  // default true — controls mirror drag behaviour
  // Labels & notes
  tableLabel?: string
  tableNote?: string
  // Table setting (plates, glasses, candles…) — a snapshot, so editing one table never changes another
  tableSetting?: TableSetting
}

/** One line of a table's setting: a catalog item and how many (per seat or per table, per the item's scope). */
export type TableSettingItem = {
  catalogItemId: string
  quantity: number
}

export type TableSetting = {
  /** Template it was applied from. Cleared once the table's own items are edited ("Custom"). */
  templateId?: string
  items: TableSettingItem[]
}

// ─── Project ──────────────────────────────────────────────────────────────────

export type ProjectStatus =
  | 'in_progress'
  | 'awaiting_client_input'
  | 'changes_suggested'
  | 'approved'
  | 'finalised'

export type Project = {
  id: string
  venueId: string
  roomId: string
  clientId: string | null
  plannerId: string | null
  status: ProjectStatus
  eventDate: string | null
  dueBy: string | null
  guestCount: number | null
  layoutObjects: LayoutObject[]
  createdAt: string
  updatedAt: string
}

// ─── Users ────────────────────────────────────────────────────────────────────

export type Planner = {
  id: string
  name: string
  email: string
  plannerCode: string
}

export type Client = {
  id: string
  name: string
  email: string | null
  linkedPlannerId: string | null
  partnerName: string | null
}

export type RentalCompany = {
  id: string
  name: string
  contactEmail: string
}