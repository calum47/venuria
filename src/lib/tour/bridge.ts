import type { Point2D } from '@/types'
import type { DbCatalogItem } from '@/types/db'

/** A table the tour's demo can place, and where: `cm` is the room position, `client` the same point in viewport pixels. */
export type DemoSpot = { item: DbCatalogItem; chairs: number; cm: Point2D; client: { x: number; y: number } }

export type CanvasBridge = {
  /**
   * Picks a table from the catalogue and a free spot for it (with room for its chairs) near the middle of the room,
   * visible on screen and outside `avoid` (the tour card). Null when there is no table or no free spot.
   */
  findTableSpot: (avoid?: { left: number; top: number; right: number; bottom: number }) => DemoSpot | null
  /** Places a catalogue item exactly as dropping it there would (same checks; a table opens the chair-count popup). */
  placeAt: (item: DbCatalogItem, cm: Point2D) => boolean
}

/**
 * How the guided tour reaches into the 2D editor for its "place a table" demo.
 * FloorPlanCanvas fills `canvas` while it is editable (not view-only, seating or zone mode) and clears it on unmount.
 * A plain object, not a store: nothing re-renders when it changes.
 */
export const tourBridge: { canvas: CanvasBridge | null } = { canvas: null }

/** Called by FloorPlanCanvas (a function, so the editor never writes to this module's object directly). */
export function setCanvasBridge(bridge: CanvasBridge | null) {
  tourBridge.canvas = bridge
}
