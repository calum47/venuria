'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { Stage, Layer, Rect, Circle, Text, Line, Group, Transformer, Image as KonvaImage } from 'react-konva'
import { useLayoutStore } from '@/stores/layoutStore'
import { useGuestStore } from '@/stores/guestStore'
import { cmToPixels, pixelsToCm, generateId } from '@/lib/utils/coordinates'
import TableSettingGlyphs from './TableSettingGlyphs'
import { LayoutObject, ObstacleShape, Point2D, ProjectZone } from '@/types'
import ZoneOverlay, { type ZoneDraft } from '@/components/zones/ZoneOverlay'
import type { ZoneTool } from '@/lib/zones'
import { DbCatalogItem, DbRoom } from '@/types/db'
import Konva from 'konva'
import { flattenForJpg, type ExportBranding } from '@/lib/pdfExport/jpgLogo'
import { mirrorDragRound, mirrorDragRect, reassignChairEdge, getTableChairConfig } from '@/lib/utils/seating'
import { getFootprintCorners, validateFootprint } from '@/lib/utils/geometry'
import { findClearOffset, type PlacementRect } from '@/lib/utils/placement'
import { getEditorClipboard, setEditorClipboard } from '@/lib/editorClipboard'
import { poseOf, remapBlockIds } from '@/lib/ceremonyBlock'

const BASE_SCALE = 2
const CANVAS_PADDING = 60
const MIN_ZOOM = 0.1
const MAX_ZOOM = 3
/** Space between a table and its chairs (cm), as in seating.ts. */
const CHAIR_GAP_CM = 5

/** What the editor page can ask the canvas to do. */
export type CanvasApi = {
  /** Adds a catalogue item in the middle of the view, on the nearest free spot. False if nothing fits. */
  addAtCenter: (item: DbCatalogItem) => boolean
  /** Adds ready-made objects (laid out around the view centre) on the nearest free spot and selects them. */
  placeGroup: (objects: LayoutObject[]) => boolean
  /** The middle of the view, in room cm. */
  viewCenterCm: () => Point2D
}


/** A selection plus the chairs of its tables and the rest of any ceremony block in it: what moves and turns together. */
function groupIds(ids: string[]): string[] {
  const objs = useLayoutStore.getState().layoutObjects
  const set = new Set(ids)
  const blocks = new Set(objs.filter((o) => set.has(o.id) && o.ceremony).map((o) => o.ceremony!.blockId))
  objs.forEach((o) => {
    if ((o.isChairFor && set.has(o.isChairFor)) || (o.ceremony && blocks.has(o.ceremony.blockId))) set.add(o.id)
  })
  return [...set]
}

type Props = {
  /** The editor fills this with the canvas actions it needs (click to add, ceremony chairs). */
  apiRef?: React.MutableRefObject<CanvasApi | null>
  /** The editor fills this with a function that downloads the current room as a JPG. */
  exportRef?: React.MutableRefObject<(() => Promise<void>) | null>
  /** The logos for the JPG export: the team's (optional) and the Venuria mark (always). */
  getExportBranding?: () => Promise<ExportBranding | null>
  catalogItems: DbCatalogItem[]
  /** Items a table setting can use (plates, glasses, candles…) — drawn on tables that have a setting. */
  settingItems?: DbCatalogItem[]
  /** Active room — supplies real bounding box dimensions from the DB. */
  currentRoom: DbRoom | null
  onZoomChange?: (zoom: number) => void
  onTableDropped?: (tableObject: LayoutObject, tableItem: DbCatalogItem) => void
  // Seating plan mode
  isGuestMode?: boolean
  /** `anchor` = the chair's rectangle in viewport pixels, so the seat popover can open next to it. */
  onChairClickInGuestMode?: (chairId: string, anchor?: { left: number; top: number; width: number; height: number }) => void
  onGuestDropOnChair?: (chairId: string, guestId: string) => void
  /** View-only: nothing can be moved, dropped, resized or deleted. */
  viewOnly?: boolean
  // ── Zones (Phase 4b) — all optional so existing callers are unaffected ──
  zones?: ProjectZone[]
  zoneMode?: boolean
  zoneTool?: ZoneTool
  selectedZoneId?: string | null
  zoneDraftColor?: string
  onZoneSelect?: (id: string | null) => void
  onZoneCreate?: (shape: ObstacleShape) => void
  onZoneChangeLocal?: (id: string, shape: ObstacleShape) => void
  onZoneCommit?: (id: string) => void
  onZoneDelete?: (id: string) => void
}

export default function FloorPlanCanvas({
  apiRef,
  exportRef,
  getExportBranding,
  catalogItems,
  settingItems = [],
  currentRoom,
  onZoomChange,
  onTableDropped,
  isGuestMode = false,
  zones = [],
  zoneMode = false,
  zoneTool = 'select',
  selectedZoneId = null,
  zoneDraftColor = '#6366f1',
  onZoneSelect,
  onZoneCreate,
  onZoneChangeLocal,
  onZoneCommit,
  onZoneDelete,
  onChairClickInGuestMode,
  onGuestDropOnChair,
  viewOnly = false,
}: Props) {
  const t = useTranslations('Canvas')
  const stageRef = useRef<Konva.Stage>(null)
  // While true the canvas draws without editing chrome (grid, selection, handles) for the JPG export.
  const [exporting, setExporting] = useState(false)
  const transformerRef = useRef<Konva.Transformer>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const isPanning = useRef(false)
  // Left-drag pan only counts as a pan once the pointer moves past a small threshold;
  // below it the gesture is still a plain click (deselect). didPan then suppresses
  // the click that follows mouseup so a pan doesn't clear the selection.
  const didPan = useRef(false)
  const panOrigin = useRef({ x: 0, y: 0 })
  const lastPointerPos = useRef({ x: 0, y: 0 })
  const rawDragPosCm = useRef<{ x: number; y: number } | null>(null)
  const stagePosRef = useRef({ x: 0, y: 0 })
  const zoomRef = useRef(1)
  const selectionStart = useRef<{ x: number; y: number } | null>(null)
  const isSelecting = useRef(false)
  const multiDragStartPositions = useRef<Map<string, { x: number; y: number }>>(new Map())
  const multiDragStartPosCm = useRef<{ x: number; y: number } | null>(null)
  // Everything that moves with the current drag: the selection plus the chairs of selected tables, or one table and its chairs.
  const dragGroupIds = useRef<string[]>([])
  // The last spot a dragged table chair could sit; it stays there when the pointer goes into a wall, pillar or table.
  const chairLastValid = useRef<{ x: number; y: number; rotationDeg: number } | null>(null)

  const {
    layoutObjects,
    selectedObjectId,
    snapToGrid: snapEnabled,
    gridSizeCm,
    addObject,
    updateObject,
    selectObject,
    selectedObjectIds,
    setSelectedObjectIds,
    deleteSelection,
    setPositions,
    holdHistory,
    rotateObjectWithChairs,
  } = useLayoutStore()

  const { getGuestForChair } = useGuestStore()

  // 0 until the container is measured, so the first fit uses the real canvas size (not a guess, which left the map small in a corner).
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })
  const [zoom, setZoom] = useState(1)
  const [stagePos, setStagePos] = useState({ x: 0, y: 0 })
  const [tooltip, setTooltip] = useState<{ text: string; x: number; y: number } | null>(null)
  const [selectionRect, setSelectionRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  // Zone drawing (Phase 4b). Draft lives here because it needs the stage's
  // pointer/zoom/pan state; the overlay component just renders it.
  const [zoneDraft, setZoneDraft] = useState<ZoneDraft | null>(null)
  const zoneRectStart = useRef<Point2D | null>(null)

  // Room dimensions come from the DB via props; fall back to sensible defaults while loading
  const roomWidthCm = currentRoom?.bounding_box_width_cm ?? 1500
  const roomDepthCm = currentRoom?.bounding_box_depth_cm ?? 1000
  const roomName = currentRoom ? `${currentRoom.name}  (${roomWidthCm / 100}m × ${roomDepthCm / 100}m)` : t('loading')

  // Traced wall boundary + obstacles set by the venue manager (Phase 3 floor
  // plan tool). Empty floor_polygon means this room hasn't been traced yet.
  const boundaryPolygonCm = (currentRoom?.floor_polygon as Point2D[] | undefined) ?? []
  const hasTracedBoundary = boundaryPolygonCm.length >= 3
  const obstacles = (currentRoom?.obstacles as ObstacleShape[] | undefined) ?? []
  const boundaryPolygonPx = boundaryPolygonCm.map((p) => ({
    x: cmToPixels(p.x, BASE_SCALE) + CANVAS_PADDING,
    y: cmToPixels(p.y, BASE_SCALE) + CANVAS_PADDING,
  }))

  // Boundary for every collision check. An untraced room uses a synthetic rectangle (0,0)-(roomWidthCm,roomDepthCm), so rotation-aware polygon logic works there too.
  const effectiveBoundaryCm: Point2D[] = hasTracedBoundary
    ? boundaryPolygonCm
    : [
        { x: 0, y: 0 },
        { x: roomWidthCm, y: 0 },
        { x: roomWidthCm, y: roomDepthCm },
        { x: 0, y: roomDepthCm },
      ]

  // Keyed by the url the image was loaded for; a stale image is dropped once the url no longer matches (no sync setState).
  const [loadedFloorPlan, setLoadedFloorPlan] = useState<{ url: string; img: HTMLImageElement } | null>(null)
  useEffect(() => {
    const url = currentRoom?.floor_plan_image_url
    if (!url) return
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.src = url
    img.onload = () => setLoadedFloorPlan({ url, img })
  }, [currentRoom?.floor_plan_image_url])
  const floorPlanImage =
    loadedFloorPlan && loadedFloorPlan.url === currentRoom?.floor_plan_image_url ? loadedFloorPlan.img : null

  // The PNG was calibrated in its own pixel space (cm_per_px) — convert that to
  // room cm, then to canvas px, so it lines up under the traced boundary/objects
  // regardless of the image's native resolution.
  const floorPlanWidthPx =
    currentRoom?.cm_per_px && currentRoom.floor_plan_image_width_px
      ? cmToPixels(currentRoom.floor_plan_image_width_px * currentRoom.cm_per_px, BASE_SCALE)
      : 0
  const floorPlanDepthPx =
    currentRoom?.cm_per_px && currentRoom.floor_plan_image_height_px
      ? cmToPixels(currentRoom.floor_plan_image_height_px * currentRoom.cm_per_px, BASE_SCALE)
      : 0

  const gridSizePx = cmToPixels(gridSizeCm, BASE_SCALE)
  const roomWidthPx = cmToPixels(roomWidthCm, BASE_SCALE)
  const roomDepthPx = cmToPixels(roomDepthCm, BASE_SCALE)
  const roomOffsetX = CANVAS_PADDING
  const roomOffsetY = CANVAS_PADDING
  const totalWidth = roomWidthPx + CANVAS_PADDING * 2
  const totalHeight = roomDepthPx + CANVAS_PADDING * 2

  useEffect(() => { stagePosRef.current = stagePos }, [stagePos])
  useEffect(() => { zoomRef.current = zoom }, [zoom])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const measure = () => setStageSize({ width: container.offsetWidth, height: container.offsetHeight })
    measure()
    // ResizeObserver, not only window resize: the side panels opening or closing resizes the canvas too.
    const ro = new ResizeObserver(measure)
    ro.observe(container)
    return () => ro.disconnect()
  }, [])

  // The view as last fitted, to tell whether the person has zoomed or panned since.
  const lastFit = useRef<{ zoom: number; x: number; y: number } | null>(null)

  // Zoom and position that show the whole room, centred and as large as the canvas allows.
  const fitToScreen = useCallback(() => {
    if (stageSize.width < 50 || stageSize.height < 50) return
    const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.min(stageSize.width / totalWidth, stageSize.height / totalHeight)))
    const pos = { x: (stageSize.width - totalWidth * z) / 2, y: (stageSize.height - totalHeight * z) / 2 }
    lastFit.current = { zoom: z, ...pos }
    setZoom(z)
    setStagePos(pos)
    onZoomChange?.(z)
  }, [stageSize.width, stageSize.height, totalWidth, totalHeight, onZoomChange])

  // Fit when a room is first shown (and again if the person switches room). While the view is still the fitted one
  // (no zoom or pan yet), a change in canvas size fits again: a bigger window, or a side panel opening or closing.
  // Once the person zooms or pans, the view is theirs.
  const fittedKey = useRef<string | null>(null)
  useEffect(() => {
    const key = currentRoom?.id ?? null
    if (!key || stageSize.width < 50 || stageSize.height < 50) return
    const f = lastFit.current
    const untouched = !!f && zoomRef.current === f.zoom && stagePosRef.current.x === f.x && stagePosRef.current.y === f.y
    if (fittedKey.current === key && !untouched) return
    fittedKey.current = key
    fitToScreen()
  }, [currentRoom?.id, stageSize.width, stageSize.height, fitToScreen])

  useEffect(() => {
    if (!transformerRef.current || !stageRef.current) return
    const stage = stageRef.current
    const editing = !isGuestMode && !zoneMode && !viewOnly
    // One item: its own rotate handle. A group: one handle that turns everything around the group's middle.
    const ids = !editing ? [] : selectedObjectIds.length > 1 ? groupIds(selectedObjectIds) : selectedObjectId ? [selectedObjectId] : []
    const nodes = ids.map((id) => stage.findOne(`#${id}`)).filter((n): n is Konva.Node => !!n)
    transformerRef.current.nodes(nodes)
    transformerRef.current.getLayer()?.batchDraw()
    // layoutObjects: a just-added table is selected before it is drawn (its chair count is asked first), so attach once it exists.
  }, [selectedObjectId, selectedObjectIds, isGuestMode, zoneMode, viewOnly, layoutObjects])

  const handleWheel = useCallback((e: Konva.KonvaEventObject<WheelEvent>) => {
    e.evt.preventDefault()
    const stage = stageRef.current
    if (!stage) return
    const oldZoom = zoomRef.current
    const pointer = stage.getPointerPosition()
    if (!pointer) return
    // Trackpad pinch and two-finger scroll send small wheel deltas: scale those proportionally. A mouse-wheel notch (large delta or line mode) keeps the fixed 10% step.
    const dy = e.evt.deltaY
    const isWheelNotch = e.evt.deltaMode !== 0 || Math.abs(dy) >= 40
    const delta = e.evt.ctrlKey
      ? -dy * 0.01
      : isWheelNotch
        ? (dy > 0 ? -0.1 : 0.1)
        : -dy * 0.003
    const newZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, oldZoom + delta))
    const mousePointTo = { x: (pointer.x - stage.x()) / oldZoom, y: (pointer.y - stage.y()) / oldZoom }
    setZoom(newZoom)
    setStagePos({ x: pointer.x - mousePointTo.x * newZoom, y: pointer.y - mousePointTo.y * newZoom })
    onZoomChange?.(newZoom)
  }, [onZoomChange])

  const handleZoomIn    = () => { const z = Math.min(MAX_ZOOM, zoomRef.current + 0.1); setZoom(z); onZoomChange?.(z) }
  const handleZoomOut   = () => { const z = Math.max(MIN_ZOOM, zoomRef.current - 0.1); setZoom(z); onZoomChange?.(z) }
  const handleZoomReset = () => fitToScreen()

  // True when a Konva target belongs to a placed layout object (a table/chair Group
  // or one of its shapes, or the Transformer) rather than empty canvas/room floor.
  const isOnLayoutObject = (target: Konva.Node) =>
    target.getType() === 'Group' || (target.getParent() !== null && target.getParent()?.getType() === 'Group')

  const handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    didPan.current = false
    if (e.evt.button === 1 || e.evt.button === 2) {
      e.evt.preventDefault()
      isPanning.current = true
      didPan.current = true
      lastPointerPos.current = { x: e.evt.clientX, y: e.evt.clientY }
      stageRef.current?.container().style.setProperty('cursor', 'grabbing')
      return
    }
    if (zoneMode) {
      // Zone shapes cancel bubbling on mousedown, so reaching here means
      // empty canvas: start a rect draft if that's the tool, otherwise nothing.
      if (e.evt.button !== 0 || zoneTool !== 'rect') return
      const point = getCanvasPoint()
      if (!point) return
      zoneRectStart.current = point
      setZoneDraft({ type: 'rect', startPx: point, currentPx: point })
      return
    }
    if (e.evt.button === 0) {
      const target = e.target
      const isOnObject = isOnLayoutObject(target)
      if (isOnObject) return
      // Plain left-drag on empty canvas pans. Ctrl/⌘/Shift + left-drag draws the
      // selection marquee (Ctrl+click is a right-click on macOS, so ⌘ and Shift are
      // accepted too). Guest/seating mode has no marquee, so it only pans.
      const wantsMarquee = e.evt.ctrlKey || e.evt.metaKey || e.evt.shiftKey
      if (!wantsMarquee || isGuestMode) {
        isPanning.current = true
        panOrigin.current = { x: e.evt.clientX, y: e.evt.clientY }
        lastPointerPos.current = { x: e.evt.clientX, y: e.evt.clientY }
        return
      }
      const stage = stageRef.current
      if (!stage) return
      const pos = stage.getPointerPosition()
      if (!pos) return
      const canvasX = (pos.x - stagePosRef.current.x) / zoomRef.current
      const canvasY = (pos.y - stagePosRef.current.y) / zoomRef.current
      selectionStart.current = { x: canvasX, y: canvasY }
      isSelecting.current = true
      setSelectionRect({ x: canvasX, y: canvasY, w: 0, h: 0 })
      setSelectedObjectIds([])
      selectObject(null)
    }
  }

  const handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (isPanning.current) {
      if (!didPan.current) {
        // Still within click tolerance: not a pan yet.
        const moved = Math.hypot(e.evt.clientX - panOrigin.current.x, e.evt.clientY - panOrigin.current.y)
        if (moved < 4) return
        didPan.current = true
        stageRef.current?.container().style.setProperty('cursor', 'grabbing')
      }
      const dx = e.evt.clientX - lastPointerPos.current.x
      const dy = e.evt.clientY - lastPointerPos.current.y
      lastPointerPos.current = { x: e.evt.clientX, y: e.evt.clientY }
      setStagePos((prev) => ({ x: prev.x + dx, y: prev.y + dy }))
      return
    }
    if (zoneMode) {
      if (!zoneDraft) return
      const point = getCanvasPoint()
      if (!point) return
      if (zoneDraft.type === 'rect' && zoneRectStart.current) {
        setZoneDraft({ type: 'rect', startPx: zoneRectStart.current, currentPx: point })
      } else if (zoneDraft.type === 'polygon') {
        setZoneDraft({ ...zoneDraft, cursorPx: point })
      }
      return
    }
    if (isSelecting.current && selectionStart.current) {
      const stage = stageRef.current
      if (!stage) return
      const pos = stage.getPointerPosition()
      if (!pos) return
      const canvasX = (pos.x - stagePosRef.current.x) / zoomRef.current
      const canvasY = (pos.y - stagePosRef.current.y) / zoomRef.current
      setSelectionRect({
        x: Math.min(selectionStart.current.x, canvasX),
        y: Math.min(selectionStart.current.y, canvasY),
        w: Math.abs(canvasX - selectionStart.current.x),
        h: Math.abs(canvasY - selectionStart.current.y),
      })
    }
  }

  const handleMouseUp = () => {
    if (isPanning.current) {
      isPanning.current = false
      stageRef.current?.container().style.setProperty('cursor', 'default')
      return
    }
    if (zoneMode) {
      if (zoneDraft?.type === 'rect' && zoneRectStart.current) {
        const s0 = zoneRectStart.current
        const c0 = zoneDraft.currentPx
        const w = Math.abs(c0.x - s0.x)
        const h = Math.abs(c0.y - s0.y)
        zoneRectStart.current = null
        setZoneDraft(null)
        if (w >= 16 && h >= 16) {
          onZoneCreate?.({
            id: generateId(),
            type: 'rect',
            center: canvasPxToCm({ x: (s0.x + c0.x) / 2, y: (s0.y + c0.y) / 2 }),
            widthCm: pixelsToCm(w, BASE_SCALE),
            depthCm: pixelsToCm(h, BASE_SCALE),
            rotationDeg: 0,
          })
        }
      }
      return
    }
    if (isSelecting.current && selectionStart.current) {
      const stage = stageRef.current
      if (stage) {
        const pos = stage.getPointerPosition()
        if (pos) {
          const canvasX = (pos.x - stagePosRef.current.x) / zoomRef.current
          const canvasY = (pos.y - stagePosRef.current.y) / zoomRef.current
          const rect = {
            x: Math.min(selectionStart.current.x, canvasX),
            y: Math.min(selectionStart.current.y, canvasY),
            w: Math.abs(canvasX - selectionStart.current.x),
            h: Math.abs(canvasY - selectionStart.current.y),
          }
          // A marquee drag is followed by a click on the empty floor, which would deselect it. didPan also means "swallow the next click".
          if (rect.w > 5 || rect.h > 5) didPan.current = true
          if (rect.w > 5 && rect.h > 5) {
            const selected = layoutObjects.filter((obj) => {
              const ox = cmToPixels(obj.positionCm.x, BASE_SCALE) + roomOffsetX
              const oy = cmToPixels(obj.positionCm.y, BASE_SCALE) + roomOffsetY
              return ox >= rect.x && ox <= rect.x + rect.w && oy >= rect.y && oy <= rect.y + rect.h
            })
            setSelectedObjectIds(withWholeBlocks(selected.map((o) => o.id)))
          }
        }
      }
      isSelecting.current = false
      selectionStart.current = null
      setSelectionRect(null)
    }
  }

  /**
   * Group move: finds the largest scale t∈[0,1] of the requested delta at which EVERY selected footprint stays valid.
   * One shared t keeps the group rigid and stops it together (a table and its chairs stop as one, so a chair is never
   * pushed back into its table). A member that is already out of bounds at the start is left out of the check, so one
   * bad chair cannot freeze the whole group.
   */
  const resolveGroupDelta = (
    ids: string[],
    startPositions: Map<string, { x: number; y: number }>,
    deltaCm: { x: number; y: number },
  ): number => {
    const objs = useLayoutStore.getState().layoutObjects
    const members = ids.flatMap((id) => {
      const start = startPositions.get(id)
      const memberObj = objs.find((o) => o.id === id)
      if (!start || !memberObj) return []
      const { widthCm, depthCm } = dimsOf(memberObj)
      return [{ start, widthCm, depthCm, rotationDeg: memberObj.rotationDeg ?? 0 }]
    })
    const validAt = (m: (typeof members)[number], t: number) => {
      const pos = { x: m.start.x + deltaCm.x * t, y: m.start.y + deltaCm.y * t }
      return validateFootprint(getFootprintCorners(pos, m.widthCm, m.depthCm, m.rotationDeg), effectiveBoundaryCm, obstacles).valid
    }
    const checked = members.filter((m) => validAt(m, 0))
    const isValidAt = (t: number) => checked.every((m) => validAt(m, t))
    if (isValidAt(1)) return 1
    let validT = 0
    let invalidT = 1
    for (let i = 0; i < 14; i++) {
      const midT = (validT + invalidT) / 2
      if (isValidAt(midT)) validT = midT
      else invalidT = midT
    }
    return validT
  }

  /** Width and depth (cm) of a placed object, from its catalogue item. */
  const dimsOf = (o: LayoutObject) => {
    const item = catalogItems.find((i) => i.id === o.catalogItemId)
    return { widthCm: item?.width_cm ?? 50, depthCm: item?.depth_cm ?? 50 }
  }

  /** True when an object fits at `pos` (inside the walls, off the pillars). */
  /** Ids plus every other chair of any ceremony block among them: a block is picked, moved and deleted as one. */
  const withWholeBlocks = (ids: string[]): string[] => {
    const objs = useLayoutStore.getState().layoutObjects
    const blocks = new Set(objs.filter((o) => ids.includes(o.id) && o.ceremony).map((o) => o.ceremony!.blockId))
    if (blocks.size === 0) return ids
    const set = new Set(ids)
    objs.forEach((o) => { if (o.ceremony && blocks.has(o.ceremony.blockId)) set.add(o.id) })
    return [...set]
  }

  const fitsAt = (o: LayoutObject, pos: Point2D, rotationDeg = o.rotationDeg ?? 0) => {
    const { widthCm, depthCm } = dimsOf(o)
    return validateFootprint(getFootprintCorners(pos, widthCm, depthCm, rotationDeg), effectiveBoundaryCm, obstacles).valid
  }

  /** The middle of what the person is looking at, in room cm. */
  const viewCenterCm = (): Point2D => {
    const px = { x: (stageSize.width / 2 - stagePosRef.current.x) / zoomRef.current, y: (stageSize.height / 2 - stagePosRef.current.y) / zoomRef.current }
    return { x: pixelsToCm(px.x - roomOffsetX, BASE_SCALE), y: pixelsToCm(px.y - roomOffsetY, BASE_SCALE) }
  }

  /** The room space a table will need once its chairs are in: the table grown by a chair on every side. */
  const chairRingRect = (table: LayoutObject, item: DbCatalogItem): PlacementRect => {
    const chairItem = catalogItems.find((i) => i.category === 'chairs')
    const pad = getTableChairConfig(item.name).acceptsChairs ? CHAIR_GAP_CM + (chairItem?.depth_cm ?? 45) : 0
    return { center: table.positionCm, widthCm: (item.width_cm ?? 50) + 2 * pad, depthCm: (item.depth_cm ?? 50) + 2 * pad, rotationDeg: table.rotationDeg ?? 0 }
  }

  /**
   * Moves a new group (a table, a paste, a block of ceremony chairs) to the nearest spot where all of it fits: inside the
   * walls, off the pillars and off the furniture already there. The first object is the anchor that snaps to the grid.
   * `rects` overrides the space checked (e.g. a table plus room for the chairs it is about to get). null if nothing fits.
   */
  const placeGroupClear = (objects: LayoutObject[], rects?: PlacementRect[]): LayoutObject[] | null => {
    if (objects.length === 0) return objects
    const ids = new Set(objects.map((o) => o.id))
    const anchor = objects[0].positionCm
    const snapStep = snapEnabled ? gridSizeCm : 0
    const pre = snapStep
      ? { x: Math.round(anchor.x / snapStep) * snapStep - anchor.x, y: Math.round(anchor.y / snapStep) * snapStep - anchor.y }
      : { x: 0, y: 0 }
    const groupRects = (rects ?? objects.map((o) => ({ center: o.positionCm, ...dimsOf(o), rotationDeg: o.rotationDeg ?? 0 })))
      .map((r) => ({ ...r, center: { x: r.center.x + pre.x, y: r.center.y + pre.y } }))
    const occupied: PlacementRect[] = useLayoutStore.getState().layoutObjects
      .filter((o) => !ids.has(o.id))
      .map((o) => ({ center: o.positionCm, ...dimsOf(o), rotationDeg: o.rotationDeg ?? 0 }))
    const off = findClearOffset({
      rects: groupRects,
      desired: { x: 0, y: 0 },
      boundary: effectiveBoundaryCm,
      obstacles,
      occupied,
      maxRadiusCm: Math.max(roomWidthCm, roomDepthCm),
      stepCm: snapStep,
    })
    if (!off) return null
    const dx = pre.x + off.x
    const dy = pre.y + off.y
    return objects.map((o) => ({ ...o, positionCm: { x: o.positionCm.x + dx, y: o.positionCm.y + dy } }))
  }

  /** Selects what was just added: one item gets the properties panel, several become a group selection. */
  const selectAdded = (objects: LayoutObject[]) => {
    const tops = objects.filter((o) => !o.isChairFor || !objects.some((t) => t.id === o.isChairFor))
    if (tops.length === 1) { setSelectedObjectIds([]); selectObject(tops[0].id) }
    else { selectObject(null); setSelectedObjectIds(objects.map((o) => o.id)) }
  }

  /** The current selection, with the chairs of selected tables. */
  const selectionWithChairs = (): LayoutObject[] => {
    const st = useLayoutStore.getState()
    const ids = new Set(st.selectedObjectIds.length > 0 ? st.selectedObjectIds : st.selectedObjectId ? [st.selectedObjectId] : [])
    if (ids.size === 0) return []
    st.layoutObjects.forEach((o) => { if (o.isChairFor && ids.has(o.isChairFor)) ids.add(o.id) })
    return st.layoutObjects.filter((o) => ids.has(o.id))
  }

  const copySelection = (): boolean => {
    const picked = selectionWithChairs()
    if (picked.length === 0) return false
    const pickedIds = new Set(picked.map((o) => o.id))
    setEditorClipboard({
      roomId: currentRoom?.id ?? null,
      // A chair copied without its table becomes a free-standing chair.
      objects: picked.map((o) => {
        const copy: LayoutObject = structuredClone(o)
        if (copy.isChairFor && !pickedIds.has(copy.isChairFor)) { delete copy.isChairFor; delete copy.chairEdge }
        return copy
      }),
    })
    return true
  }

  /** Pastes the clipboard next to the original (same area) or in the middle of the view (another area), on free floor. */
  const pasteClipboard = () => {
    const clipboard = getEditorClipboard()
    if (!clipboard || clipboard.objects.length === 0) return
    const idMap = new Map(clipboard.objects.map((o) => [o.id, generateId()]))
    let objects: LayoutObject[] = remapBlockIds(clipboard.objects).map((o) => {
      const copy: LayoutObject = structuredClone(o)
      copy.id = idMap.get(o.id)!
      if (copy.isChairFor) copy.isChairFor = idMap.get(copy.isChairFor)
      if (copy.chairIds) copy.chairIds = copy.chairIds.map((id) => idMap.get(id)).filter((id): id is string => !!id)
      // A copy gets no name, so two tables are never both called "Table 1".
      delete copy.tableLabel
      return copy
    })
    if (clipboard.roomId !== (currentRoom?.id ?? null)) {
      const xs = objects.map((o) => o.positionCm.x)
      const ys = objects.map((o) => o.positionCm.y)
      const c = viewCenterCm()
      const dx = c.x - (Math.min(...xs) + Math.max(...xs)) / 2
      const dy = c.y - (Math.min(...ys) + Math.max(...ys)) / 2
      objects = objects.map((o) => ({ ...o, positionCm: { x: o.positionCm.x + dx, y: o.positionCm.y + dy } }))
    }
    // Tables first, so the anchor that snaps to the grid is a table.
    objects.sort((a, b) => Number(!!a.isChairFor) - Number(!!b.isChairFor))
    const placed = placeGroupClear(objects)
    if (!placed) return
    useLayoutStore.getState().addObjects(placed)
    selectAdded(placed)
  }

  // Keyboard: Delete, Escape, undo/redo, copy/paste/duplicate. Re-bound every render so it always sees the latest state.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't hijack keys while typing in a zone name / note field.
      const el = e.target as HTMLElement | null
      const tag = el?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return
      // Another dialog (chair count, ceremony chairs…) is open on top of the editor.
      if (document.querySelector('[data-editor-modal]')) return
      if (zoneMode) {
        if (e.key === 'Escape') { setZoneDraft(null); zoneRectStart.current = null; onZoneSelect?.(null) }
        if ((e.key === 'Delete' || e.key === 'Backspace') && selectedZoneId) onZoneDelete?.(selectedZoneId)
        return
      }
      if (isGuestMode || viewOnly) return
      const mod = e.metaKey || e.ctrlKey
      const key = e.key.toLowerCase()
      if (mod && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) useLayoutStore.getState().redo()
        else useLayoutStore.getState().undo()
        return
      }
      if (mod && key === 'y') { e.preventDefault(); useLayoutStore.getState().redo(); return }
      if (mod && key === 'c') { if (copySelection()) e.preventDefault(); return }
      if (mod && key === 'v') { if (getEditorClipboard()) { e.preventDefault(); pasteClipboard() } return }
      if (mod && key === 'd') { e.preventDefault(); if (copySelection()) pasteClipboard(); return }
      if (e.key === 'Escape') { selectObject(null); setSelectedObjectIds([]); return }
      if ((e.key === 'Delete' || e.key === 'Backspace') && (selectedObjectIds.length > 0 || selectedObjectId)) {
        e.preventDefault()
        const before = new Set(useLayoutStore.getState().layoutObjects.map((o) => o.id))
        deleteSelection()
        // Free any guest seated on a chair that just went away (in-memory; the
        // layout autosave removes the chair rows themselves).
        const after = new Set(useLayoutStore.getState().layoutObjects.map((o) => o.id))
        before.forEach((id) => { if (!after.has(id)) useGuestStore.getState().unassignChair(id) })
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  })

  // JPG of the current room as drawn: tables, chairs, zones, obstacles and labels,
  // without grid, selection or handles. Renders at 2x for a sharp image on a white
  // background (JPG has no transparency; transparent pixels would turn black).
  const exportJpg = async () => {
    const stage = stageRef.current
    if (!stage || !currentRoom) return
    const xs = hasTracedBoundary ? boundaryPolygonPx.map((p) => p.x) : [roomOffsetX, roomOffsetX + roomWidthPx]
    const ys = hasTracedBoundary ? boundaryPolygonPx.map((p) => p.y) : [roomOffsetY, roomOffsetY + roomDepthPx]
    const margin = 16
    const x = Math.max(0, Math.min(...xs) - margin)
    const y = Math.max(0, Math.min(...ys) - margin)
    const width = Math.max(...xs) + margin - x
    const height = Math.max(...ys) + margin - y

    setExporting(true)
    // Let React redraw without the editing chrome before capturing.
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
    const prev = { scale: stage.scale(), pos: stage.position() }
    try {
      stage.scale({ x: 1, y: 1 })
      stage.position({ x: 0, y: 0 })
      const shot = stage.toCanvas({ x, y, width, height, pixelRatio: 2 })
      // Logos that cannot be loaded never block the export (the Venuria name is then printed as text).
      const branding = getExportBranding ? await getExportBranding().catch(() => null) : null
      const flat = await flattenForJpg(shot, branding)
      const url = flat.toDataURL('image/jpeg', 0.92)
      const safe = currentRoom.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'room'
      const link = document.createElement('a')
      link.href = url
      link.download = `venuria-${safe}.jpg`
      document.body.appendChild(link)
      link.click()
      link.remove()
    } finally {
      stage.scale(prev.scale)
      stage.position(prev.pos)
      stage.batchDraw()
      setExporting(false)
    }
  }
  useEffect(() => {
    if (!exportRef) return
    exportRef.current = exportJpg
    return () => { exportRef.current = null }
  })

  const renderGrid = () => {
    const lines = []
    for (let x = 0; x <= roomWidthPx; x += gridSizePx)
      lines.push(<Line key={`v-${x}`} points={[roomOffsetX + x, roomOffsetY, roomOffsetX + x, roomOffsetY + roomDepthPx]} stroke="#e5e7eb" strokeWidth={0.5} />)
    for (let y = 0; y <= roomDepthPx; y += gridSizePx)
      lines.push(<Line key={`h-${y}`} points={[roomOffsetX, roomOffsetY + y, roomOffsetX + roomWidthPx, roomOffsetY + y]} stroke="#e5e7eb" strokeWidth={0.5} />)
    return lines
  }

  const settingItemMap = new Map(settingItems.map((i) => [i.id, i]))

  const renderObject = (obj: LayoutObject) => {
    const x = cmToPixels(obj.positionCm.x, BASE_SCALE) + roomOffsetX
    const y = cmToPixels(obj.positionCm.y, BASE_SCALE) + roomOffsetY
    const isSelected = obj.id === selectedObjectId && !exporting
    const isMultiSelected = selectedObjectIds.includes(obj.id) && !exporting

    const catalogItem = catalogItems.find((i) => i.id === obj.catalogItemId)
    const widthPx = cmToPixels(catalogItem?.width_cm ?? 50, BASE_SCALE)
    const depthPx = cmToPixels(catalogItem?.depth_cm ?? 50, BASE_SCALE)
    const isRound = catalogItem?.name?.toLowerCase().includes('round') ?? false
    const radius = widthPx / 2
    const category = catalogItem?.category ?? 'tables'

    const parentTable = obj.isChairFor ? layoutObjects.find((o) => o.id === obj.isChairFor) : null
    const parentTableItem = parentTable ? catalogItems.find((i) => i.id === parentTable.catalogItemId) : null
    const parentIsRound = parentTableItem?.name?.toLowerCase().includes('round') ?? false
    const isChair = !!obj.isChairFor

    const assignedGuest = isChair ? getGuestForChair(obj.id) : null
    const chairIndex = isChair
      ? layoutObjects.filter((o) => o.isChairFor === obj.isChairFor).findIndex((o) => o.id === obj.id) + 1
      : null

    const fillColor = isGuestMode && isChair
      ? assignedGuest ? '#fef3c7' : '#f9fafb'
      : isSelected
        ? category === 'decorations' ? '#fde68a' : category === 'chairs' ? '#bbf7d0' : '#bfdbfe'
        : isMultiSelected
          ? category === 'decorations' ? '#ede9fe' : category === 'chairs' ? '#e9d5ff' : '#ede9fe'
          : category === 'decorations' ? '#fef3c7' : category === 'chairs' ? '#dcfce7' : '#dbeafe'

    const strokeColor = isGuestMode && isChair
      ? assignedGuest ? '#f59e0b' : '#d1d5db'
      : isSelected
        ? category === 'decorations' ? '#d97706' : category === 'chairs' ? '#16a34a' : '#2563eb'
        : isMultiSelected
          ? '#7c3aed'
          : category === 'decorations' ? '#fcd34d' : category === 'chairs' ? '#86efac' : '#93c5fd'

    const toPx = (p: Point2D) => ({ x: cmToPixels(p.x, BASE_SCALE) + roomOffsetX, y: cmToPixels(p.y, BASE_SCALE) + roomOffsetY })
    const nodeCm = (node: Konva.Node): Point2D => ({ x: pixelsToCm(node.x() - roomOffsetX, BASE_SCALE), y: pixelsToCm(node.y() - roomOffsetY, BASE_SCALE) })

    /** Moves the whole drag group by `delta`, cut short so every piece stays inside; returns the delta actually used. */
    const moveDragGroup = (delta: Point2D): Point2D => {
      const ids = dragGroupIds.current
      const t = resolveGroupDelta(ids, multiDragStartPositions.current, delta)
      const positions = new Map<string, Point2D>()
      ids.forEach((id) => {
        const start = multiDragStartPositions.current.get(id)
        if (start) positions.set(id, { x: start.x + delta.x * t, y: start.y + delta.y * t })
      })
      setPositions(positions)
      return { x: delta.x * t, y: delta.y * t }
    }

    /** A table chair goes where it was asked only if it fits there; otherwise it keeps its place (never into a wall or table). */
    const moveChairIfFits = (chair: LayoutObject, changes: Partial<LayoutObject>) => {
      const pos = changes.positionCm ?? chair.positionCm
      const rot = changes.rotationDeg ?? chair.rotationDeg
      if (fitsAt(chair, pos, rot)) updateObject(chair.id, changes)
      else if (changes.chairEdge) updateObject(chair.id, { chairEdge: changes.chairEdge })
    }

    const handleDragStart = (e: Konva.KonvaEventObject<DragEvent>) => {
      if (isGuestMode || viewOnly) { e.target.stopDrag(); return }
      holdHistory(true)
      const store = useLayoutStore.getState()
      const current = store.layoutObjects.find((o) => o.id === obj.id) ?? obj
      const sel = store.selectedObjectIds
      let ids: string[] = []
      if (sel.length > 1 && sel.includes(obj.id)) {
        // The selection, plus the chairs of any selected table, so a table never leaves its chairs behind.
        const set = new Set(withWholeBlocks(sel))
        store.layoutObjects.forEach((o) => { if (o.isChairFor && set.has(o.isChairFor)) set.add(o.id) })
        ids = [...set]
      } else if (obj.ceremony) {
        ids = withWholeBlocks([obj.id])
      } else if (!isChair) {
        ids = [obj.id, ...store.layoutObjects.filter((o) => o.isChairFor === obj.id).map((o) => o.id)]
      }
      dragGroupIds.current = ids
      multiDragStartPositions.current.clear()
      ids.forEach((id) => {
        const o = store.layoutObjects.find((lo) => lo.id === id)
        if (o) multiDragStartPositions.current.set(id, { x: o.positionCm.x, y: o.positionCm.y })
      })
      multiDragStartPosCm.current = { x: current.positionCm.x, y: current.positionCm.y }
      chairLastValid.current = isChair ? { x: current.positionCm.x, y: current.positionCm.y, rotationDeg: current.rotationDeg } : null
    }

    const handleDragMove = (e: Konva.KonvaEventObject<DragEvent>) => {
      if (isGuestMode) return

      // A table (with its chairs), a free item or a selection: moves as one block and stops as one block.
      if (dragGroupIds.current.length > 0 && multiDragStartPosCm.current) {
        const start = multiDragStartPosCm.current
        const cur = nodeCm(e.target)
        const used = moveDragGroup({ x: cur.x - start.x, y: cur.y - start.y })
        e.target.position(toPx({ x: start.x + used.x, y: start.y + used.y }))
        return
      }

      if (!isChair || !parentTable || !parentTableItem) return
      const existingChairs = layoutObjects.filter((o) => o.isChairFor === parentTable.id)
      const mirrorOn = parentTable.mirrorEnabled ?? true
      const cur = nodeCm(e.target)
      const chairCatalogItem = catalogItems.find((i) => i.id === obj.catalogItemId)
      const chairDepth = chairCatalogItem?.depth_cm ?? 45

      if (parentIsRound) {
        const distanceFromCenter = parentTableItem.width_cm / 2 + CHAIR_GAP_CM + chairDepth / 2
        const angleDeg = (Math.atan2(cur.y - parentTable.positionCm.y, cur.x - parentTable.positionCm.x) * 180) / Math.PI
        const angleRad = (angleDeg * Math.PI) / 180
        const locked = {
          x: parentTable.positionCm.x + distanceFromCenter * Math.cos(angleRad),
          y: parentTable.positionCm.y + distanceFromCenter * Math.sin(angleRad),
        }
        if (fitsAt(obj, locked, angleDeg + 90)) chairLastValid.current = { ...locked, rotationDeg: angleDeg + 90 }
        const lv = chairLastValid.current
        if (!lv) return
        e.target.position(toPx(lv))
        updateObject(obj.id, { rotationDeg: lv.rotationDeg })
        if (existingChairs.length % 2 === 0 && mirrorOn) {
          mirrorDragRound(obj.id, lv.rotationDeg - 90, parentTable, parentTableItem.width_cm, chairDepth, existingChairs)
            .forEach((chair) => {
              if (chair.id === obj.id) return
              const before = existingChairs.find((c) => c.id === chair.id)
              if (before) moveChairIfFits(before, { positionCm: chair.positionCm, rotationDeg: chair.rotationDeg })
            })
        }
        return
      }

      if (mirrorOn) {
        const updated = mirrorDragRect(obj, cur, parentTable, parentTableItem.width_cm, parentTableItem.depth_cm, chairDepth, existingChairs)
        updated.forEach((chair) => {
          if (chair.id === obj.id) {
            if (fitsAt(obj, chair.positionCm)) chairLastValid.current = { ...chair.positionCm, rotationDeg: obj.rotationDeg }
            const lv = chairLastValid.current
            if (!lv) return
            e.target.position(toPx(lv))
            updateObject(obj.id, { positionCm: { x: lv.x, y: lv.y } })
            return
          }
          const before = existingChairs.find((c) => c.id === chair.id)
          if (before && (before.positionCm.x !== chair.positionCm.x || before.positionCm.y !== chair.positionCm.y)) {
            moveChairIfFits(before, { positionCm: chair.positionCm })
          }
        })
        return
      }

      rawDragPosCm.current = cur
      const halfW = parentTableItem.width_cm / 2
      const halfD = parentTableItem.depth_cm / 2
      const distLong = halfD + CHAIR_GAP_CM + chairDepth / 2
      const distShort = halfW + CHAIR_GAP_CM + chairDepth / 2
      const tableRot = parentTable.rotationDeg ?? 0
      const tx = parentTable.positionCm.x
      const ty = parentTable.positionCm.y
      const edge = obj.chairEdge as 'top' | 'bottom' | 'left' | 'right'
      const cos = Math.cos((-tableRot * Math.PI) / 180)
      const sin = Math.sin((-tableRot * Math.PI) / 180)
      const ux = tx + (cur.x - tx) * cos - (cur.y - ty) * sin
      const uy = ty + (cur.x - tx) * sin + (cur.y - ty) * cos
      let lockedU: { x: number; y: number }
      if (edge === 'top')         lockedU = { x: Math.max(tx - halfW, Math.min(tx + halfW, ux)), y: ty - distLong }
      else if (edge === 'bottom') lockedU = { x: Math.max(tx - halfW, Math.min(tx + halfW, ux)), y: ty + distLong }
      else if (edge === 'left')   lockedU = { x: tx - distShort, y: Math.max(ty - halfD, Math.min(ty + halfD, uy)) }
      else                        lockedU = { x: tx + distShort, y: Math.max(ty - halfD, Math.min(ty + halfD, uy)) }
      const cos2 = Math.cos((tableRot * Math.PI) / 180)
      const sin2 = Math.sin((tableRot * Math.PI) / 180)
      const locked = {
        x: tx + (lockedU.x - tx) * cos2 - (lockedU.y - ty) * sin2,
        y: ty + (lockedU.x - tx) * sin2 + (lockedU.y - ty) * cos2,
      }
      if (fitsAt(obj, locked)) chairLastValid.current = { ...locked, rotationDeg: obj.rotationDeg }
      const lv = chairLastValid.current
      if (!lv) return
      e.target.position(toPx(lv))
      updateObject(obj.id, { positionCm: { x: lv.x, y: lv.y } })
    }

    const handleDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
      if (isGuestMode) return
      try {
        if (dragGroupIds.current.length > 0 && multiDragStartPosCm.current) {
          const start = multiDragStartPosCm.current
          let target = nodeCm(e.target)
          // A single table or item lands on the grid; a multi-selection keeps its exact offsets.
          const isSelectionDrag = useLayoutStore.getState().selectedObjectIds.length > 1
          if (snapEnabled && !isSelectionDrag) {
            target = { x: Math.round(target.x / gridSizeCm) * gridSizeCm, y: Math.round(target.y / gridSizeCm) * gridSizeCm }
          }
          const used = moveDragGroup({ x: target.x - start.x, y: target.y - start.y })
          e.target.position(toPx({ x: start.x + used.x, y: start.y + used.y }))
          return
        }

        if (!isChair || !parentTable || !parentTableItem) return
        const lv = chairLastValid.current
        const newPosCm = lv ? { x: lv.x, y: lv.y } : nodeCm(e.target)
        const existingChairs = layoutObjects.filter((o) => o.isChairFor === parentTable.id)
        const isEven = existingChairs.length % 2 === 0
        const mirrorOn = parentTable.mirrorEnabled ?? true
        const chairCatalogItem = catalogItems.find((i) => i.id === obj.catalogItemId)
        const chairDepth = chairCatalogItem?.depth_cm ?? 45

        if (parentIsRound) {
          const angleDeg = (Math.atan2(newPosCm.y - parentTable.positionCm.y, newPosCm.x - parentTable.positionCm.x) * 180) / Math.PI
          if (isEven && mirrorOn) {
            mirrorDragRound(obj.id, angleDeg, parentTable, parentTableItem.width_cm, chairDepth, existingChairs)
              .forEach((chair) => {
                const before = existingChairs.find((c) => c.id === chair.id)
                if (before) moveChairIfFits(before, { positionCm: chair.positionCm, rotationDeg: chair.rotationDeg })
              })
          } else {
            updateObject(obj.id, { positionCm: newPosCm, rotationDeg: angleDeg + 90 })
          }
          e.target.position(toPx(useLayoutStore.getState().layoutObjects.find((o) => o.id === obj.id)?.positionCm ?? newPosCm))
          return
        }

        const reassignPos = rawDragPosCm.current ?? newPosCm
        rawDragPosCm.current = null
        const reassigned = reassignChairEdge(obj, reassignPos, parentTable, parentTableItem.width_cm, parentTableItem.depth_cm, chairDepth, existingChairs)
        const draggedResult = reassigned.find((c) => c.id === obj.id)
        const edgeChanged = draggedResult?.chairEdge !== obj.chairEdge
        if (edgeChanged) {
          reassigned.forEach((chair) => {
            const before = existingChairs.find((c) => c.id === chair.id)
            if (before) moveChairIfFits(before, { positionCm: chair.positionCm, rotationDeg: chair.rotationDeg, chairEdge: chair.chairEdge })
          })
        } else if (isEven && mirrorOn) {
          mirrorDragRect(obj, newPosCm, parentTable, parentTableItem.width_cm, parentTableItem.depth_cm, chairDepth, existingChairs)
            .forEach((chair) => {
              const before = existingChairs.find((c) => c.id === chair.id)
              if (before) moveChairIfFits(before, { positionCm: chair.positionCm })
            })
        } else {
          updateObject(obj.id, { positionCm: newPosCm })
        }
        e.target.position(toPx(useLayoutStore.getState().layoutObjects.find((o) => o.id === obj.id)?.positionCm ?? newPosCm))
      } finally {
        dragGroupIds.current = []
        multiDragStartPositions.current.clear()
        multiDragStartPosCm.current = null
        chairLastValid.current = null
        holdHistory(false)
      }
    }

    // Rotating a table turns its chairs with it, live, around the table's centre. Chairs are found by their table
    // (isChairFor), not by the table's chairIds list, which older tables may lack.
    // With a group selected, the handle turns every piece around the group's middle; each piece stores its own result.
    const isGroupTransform = () => (transformerRef.current?.nodes().length ?? 0) > 1
    const handleTransform = (e: Konva.KonvaEventObject<Event>) => {
      if (isGroupTransform()) return
      rotateObjectWithChairs(obj.id, e.target.rotation())
      // The handle turns the shape around the middle of its outline; keep it on the table's own centre instead.
      e.target.position(toPx(obj.positionCm))
    }
    const handleTransformEnd = (e: Konva.KonvaEventObject<Event>) => {
      if (isGroupTransform()) updateObject(obj.id, { positionCm: nodeCm(e.target), rotationDeg: e.target.rotation() })
      else handleTransform(e)
      holdHistory(false)
    }

    const handleClick = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
      if (isGuestMode && isChair) {
        const box = stageRef.current?.container().getBoundingClientRect()
        const chairRect = e.currentTarget.getClientRect()
        onChairClickInGuestMode?.(obj.id, box ? { left: box.left + chairRect.x, top: box.top + chairRect.y, width: chairRect.width, height: chairRect.height } : undefined)
        return
      }
      // Shift, ⌘ or Ctrl + click adds the item to the selection, or takes it out.
      const ev = e.evt as MouseEvent
      if (!isGuestMode && (ev.shiftKey || ev.metaKey || ev.ctrlKey)) {
        const st = useLayoutStore.getState()
        const current = st.selectedObjectIds.length > 0 ? st.selectedObjectIds : st.selectedObjectId ? [st.selectedObjectId] : []
        const mine = withWholeBlocks([obj.id])
        const next = current.includes(obj.id) ? current.filter((id) => !mine.includes(id)) : [...current, ...mine]
        if (next.length === 1) { setSelectedObjectIds([]); selectObject(next[0]) }
        else { selectObject(null); setSelectedObjectIds(next) }
        return
      }
      // A ceremony chair picks its whole block (edited in the side panel).
      if (obj.ceremony) { selectObject(null); setSelectedObjectIds(withWholeBlocks([obj.id])); return }
      setSelectedObjectIds([])
      selectObject(obj.id)
    }

    const rawRot = obj.rotationDeg % 360
    const normalizedRot = rawRot > 90 && rawRot <= 270 ? rawRot + 180 : rawRot

    const label = isGuestMode && isChair
      ? assignedGuest ? assignedGuest.name : String(chairIndex ?? '')
      : obj.tableLabel
        ? obj.tableLabel
        : catalogItem?.name ?? obj.catalogItemId

    return (
      <Group
        key={obj.id}
        id={obj.id}
        x={x}
        y={y}
        rotation={obj.rotationDeg}
        draggable={!isGuestMode && !zoneMode && !viewOnly}
        listening={!zoneMode}
        onDragStart={handleDragStart}
        onDragMove={handleDragMove}
        onDragEnd={handleDragEnd}
        onClick={handleClick}
        onTap={handleClick}
        onTransformStart={() => holdHistory(true)}
        onTransform={handleTransform}
        onTransformEnd={handleTransformEnd}
      >
        {isRound ? (
          <Circle radius={radius} fill={fillColor} stroke={strokeColor} strokeWidth={isGuestMode && isChair ? 1.5 : 1} />
        ) : category === 'chairs' ? (
          <Rect width={widthPx} height={depthPx} offsetX={widthPx / 2} offsetY={depthPx / 2} fill={fillColor} stroke={strokeColor} strokeWidth={isGuestMode && isChair ? 1.5 : 1} cornerRadius={3} />
        ) : category === 'decorations' ? (
          <Rect width={widthPx} height={depthPx} offsetX={widthPx / 2} offsetY={depthPx / 2} fill={fillColor} stroke={strokeColor} strokeWidth={1} cornerRadius={2} />
        ) : (
          <Rect width={widthPx} height={depthPx} offsetX={widthPx / 2} offsetY={depthPx / 2} fill={fillColor} stroke={strokeColor} strokeWidth={1} />
        )}
        {/* Table setting: place settings at the chairs and decor down the middle. Under the label. */}
        {!isChair && category === 'tables' && obj.tableSetting && catalogItem && (
          <TableSettingGlyphs
            table={obj}
            tableItem={catalogItem}
            isRound={isRound}
            chairs={layoutObjects.filter((o) => o.isChairFor === obj.id)}
            settingItems={settingItemMap}
            scale={BASE_SCALE}
            detailed={zoom >= 0.5 || exporting}
          />
        )}
        <Text
          text={label}
          fontSize={Math.max(6, Math.min(widthPx * 0.18, 11))}
          fill={isGuestMode && isChair && assignedGuest ? '#92400e' : '#374151'}
          width={isRound ? radius * 1.2 : widthPx * 0.9}
          height={isRound ? radius * 1.2 : depthPx * 0.9}
          offsetX={isRound ? radius * 0.6 : widthPx * 0.45}
          offsetY={isRound ? radius * 0.6 : depthPx * 0.45}
          align="center"
          verticalAlign="middle"
          wrap="word"
          rotation={-obj.rotationDeg + normalizedRot}
        />
        {obj.tableNote && !isChair && (
          <Text
            text="📝"
            fontSize={28}
            x={isRound ? -14 : widthPx / 2 - 36}
            y={isRound ? -radius * 0.6 : -depthPx / 2 + 6}
            rotation={-obj.rotationDeg + normalizedRot}
            onMouseEnter={() => {
              const stage = stageRef.current
              if (!stage) return
              const pointer = stage.getPointerPosition()
              if (!pointer) return
              setTooltip({ text: obj.tableNote!, x: pointer.x, y: pointer.y })
              stage.container().style.cursor = 'default'
            }}
            onMouseMove={() => {
              const stage = stageRef.current
              if (!stage) return
              const pointer = stage.getPointerPosition()
              if (!pointer) return
              setTooltip((prev) => prev ? { ...prev, x: pointer.x, y: pointer.y } : null)
            }}
            onMouseLeave={() => setTooltip(null)}
          />
        )}
      </Group>
    )
  }

  // Ceremony blocks: a small marker at the front (where the altar goes). Drag it to move the block; click it to edit.
  const blockMarkerStart = useRef<{ pose: Point2D; ids: string[] } | null>(null)
  const firstChairOfBlock = new Map<string, LayoutObject>()
  layoutObjects.forEach((o) => { if (o.ceremony && !firstChairOfBlock.has(o.ceremony.blockId)) firstChairOfBlock.set(o.ceremony.blockId, o) })
  const renderBlockMarker = ([blockId, chair]: [string, LayoutObject]) => {
    const { widthCm, depthCm } = dimsOf(chair)
    const pose = poseOf(chair, widthCm, depthCm)
    if (!pose) return null
    const selected = !exporting && selectedObjectIds.includes(chair.id)
    const size = cmToPixels(36, BASE_SCALE)
    const toPx = (p: Point2D) => ({ x: cmToPixels(p.x, BASE_SCALE) + roomOffsetX, y: cmToPixels(p.y, BASE_SCALE) + roomOffsetY })
    const nodeCm = (n: Konva.Node): Point2D => ({ x: pixelsToCm(n.x() - roomOffsetX, BASE_SCALE), y: pixelsToCm(n.y() - roomOffsetY, BASE_SCALE) })
    const pick = () => { selectObject(null); setSelectedObjectIds(withWholeBlocks([chair.id])) }
    return (
      <Group
        key={`marker-${blockId}`}
        {...toPx(pose)}
        rotation={pose.rotationDeg}
        draggable={!isGuestMode && !zoneMode && !viewOnly}
        listening={!zoneMode}
        onClick={pick}
        onTap={pick}
        onDragStart={() => {
          holdHistory(true)
          const ids = withWholeBlocks([chair.id])
          const objs = useLayoutStore.getState().layoutObjects
          multiDragStartPositions.current.clear()
          ids.forEach((id) => { const o = objs.find((x) => x.id === id); if (o) multiDragStartPositions.current.set(id, { ...o.positionCm }) })
          blockMarkerStart.current = { pose: { x: pose.x, y: pose.y }, ids }
        }}
        onDragMove={(e) => {
          const st = blockMarkerStart.current
          if (!st) return
          const cur = nodeCm(e.target)
          const delta = { x: cur.x - st.pose.x, y: cur.y - st.pose.y }
          const t = resolveGroupDelta(st.ids, multiDragStartPositions.current, delta)
          const positions = new Map<string, Point2D>()
          st.ids.forEach((id) => { const p0 = multiDragStartPositions.current.get(id); if (p0) positions.set(id, { x: p0.x + delta.x * t, y: p0.y + delta.y * t }) })
          setPositions(positions)
          e.target.position(toPx({ x: st.pose.x + delta.x * t, y: st.pose.y + delta.y * t }))
        }}
        onDragEnd={() => { blockMarkerStart.current = null; multiDragStartPositions.current.clear(); holdHistory(false) }}
      >
        {/* Invisible, larger hit area so the marker is easy to grab */}
        <Circle radius={size} fill="transparent" />
        <Rect width={size} height={size} offsetX={size / 2} offsetY={size / 2} rotation={45} fill={selected ? '#ede9fe' : '#ffffff'} stroke={selected ? '#7c3aed' : '#a78bfa'} strokeWidth={1.5} />
        <Line points={[0, size * 0.9, 0, size * 1.6]} stroke={selected ? '#7c3aed' : '#a78bfa'} strokeWidth={1.5} dash={[3, 3]} />
      </Group>
    )
  }

  const handleStageClick = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (didPan.current) { didPan.current = false; return }
    setTooltip(null)
    if (zoneMode) {
      if (zoneTool === 'polygon') {
        const point = getCanvasPoint()
        if (!point) return
        setZoneDraft((prev) => {
          const pts = prev?.type === 'polygon' ? prev.pointsPx : []
          const last = pts[pts.length - 1]
          // A double-click also fires two clicks at the same spot — ignore the repeat.
          if (last && Math.hypot(last.x - point.x, last.y - point.y) < 3) return prev
          return { type: 'polygon', pointsPx: [...pts, point], cursorPx: point }
        })
        return
      }
      if (e.target === e.target.getStage()) onZoneSelect?.(null)
      return
    }
    // The canvas background and room floor are Rects, so e.target is rarely the Stage
    // itself — any click that isn't on a placed object counts as "empty canvas".
    if (!isOnLayoutObject(e.target) && !isGuestMode) {
      selectObject(null)
      setSelectedObjectIds([])
    }
  }

  const handleStageDblClick = () => {
    if (!zoneMode || zoneDraft?.type !== 'polygon') return
    const pts = zoneDraft.pointsPx
    setZoneDraft(null)
    if (pts.length < 3) return
    onZoneCreate?.({ id: generateId(), type: 'polygon', points: pts.map(canvasPxToCm) })
  }

  /** Stage pointer → canvas px (undoing the stage's own pan/zoom). */
  function getCanvasPoint(): Point2D | null {
    const stage = stageRef.current
    if (!stage) return null
    const pos = stage.getPointerPosition()
    if (!pos) return null
    return { x: (pos.x - stagePosRef.current.x) / zoomRef.current, y: (pos.y - stagePosRef.current.y) / zoomRef.current }
  }
  function canvasPxToCm(p: Point2D): Point2D {
    return { x: pixelsToCm(p.x - roomOffsetX, BASE_SCALE), y: pixelsToCm(p.y - roomOffsetY, BASE_SCALE) }
  }
  function cmToCanvasPx(p: Point2D): Point2D {
    return { x: cmToPixels(p.x, BASE_SCALE) + roomOffsetX, y: cmToPixels(p.y, BASE_SCALE) + roomOffsetY }
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()

    // Guest dragging from the panel onto the canvas — find the nearest chair
    const guestId = e.dataTransfer.getData('guestId')
    if (guestId && isGuestMode) {
      const stage = stageRef.current
      if (!stage) return
      const stageBox = stage.container().getBoundingClientRect()
      const dropX = (e.clientX - stageBox.left - stagePosRef.current.x) / zoomRef.current
      const dropY = (e.clientY - stageBox.top - stagePosRef.current.y) / zoomRef.current

      let closestChair: LayoutObject | null = null
      let closestDist = 30 / zoomRef.current
      for (const obj of layoutObjects) {
        if (!obj.isChairFor) continue
        const ox = cmToPixels(obj.positionCm.x, BASE_SCALE) + roomOffsetX
        const oy = cmToPixels(obj.positionCm.y, BASE_SCALE) + roomOffsetY
        const dist = Math.sqrt((ox - dropX) ** 2 + (oy - dropY) ** 2)
        if (dist < closestDist) { closestDist = dist; closestChair = obj }
      }

      if (closestChair) onGuestDropOnChair?.(closestChair.id, guestId)
      return
    }

    // Catalog item drop
    const itemData = e.dataTransfer.getData('catalogItem')
    if (!itemData || isGuestMode || zoneMode || viewOnly) return
    const item: DbCatalogItem = JSON.parse(itemData)
    const stage = stageRef.current
    if (!stage) return
    const stageBox = stage.container().getBoundingClientRect()
    const x = (e.clientX - stageBox.left - stagePosRef.current.x) / zoomRef.current
    const y = (e.clientY - stageBox.top - stagePosRef.current.y) / zoomRef.current
    placeCatalogItem(item, { x: pixelsToCm(x - roomOffsetX, BASE_SCALE), y: pixelsToCm(y - roomOffsetY, BASE_SCALE) })
  }

  /**
   * Places a catalogue item at a room position (cm): what a drop or a click in the catalogue does. If that spot is on a
   * wall, a pillar or other furniture, the item goes to the nearest free spot instead (a table keeps room for its chairs).
   * False only when nothing fits anywhere in the area.
   */
  const placeCatalogItem = (item: DbCatalogItem, candidateCm: Point2D): boolean => {
    const newObject: LayoutObject = {
      id: generateId(),
      catalogItemId: item.id,
      positionCm: candidateCm,
      rotationDeg: 0,
      quantity: 1,
    }
    const rects = item.category === 'tables' ? [chairRingRect(newObject, item)] : undefined
    const placed = placeGroupClear([newObject], rects)?.[0]
    if (!placed) return false
    if (item.category === 'tables' && onTableDropped) onTableDropped(placed, item)
    else addObject(placed)
    setSelectedObjectIds([])
    selectObject(placed.id)
    return true
  }

  /** Ready-made objects (ceremony chairs): placed as one block on free floor, then selected so they move together. */
  const placeGroup = (objects: LayoutObject[]): boolean => {
    const placed = placeGroupClear(objects)
    if (!placed) return false
    useLayoutStore.getState().addObjects(placed)
    selectAdded(placed)
    return true
  }

  useEffect(() => {
    if (!apiRef) return
    apiRef.current = {
      addAtCenter: (item) => (isGuestMode || zoneMode || viewOnly ? false : placeCatalogItem(item, viewCenterCm())),
      placeGroup,
      viewCenterCm,
    }
    return () => { apiRef.current = null }
  })

  return (
    <div className="relative w-full h-full">

      {/* Zoom controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1 bg-white border border-gray-200 rounded-lg shadow-sm px-2 py-1">
        <button onClick={handleZoomOut}   className="w-7 h-7 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded-lg font-medium text-lg">−</button>
        <button onClick={handleZoomReset} className="px-2 text-xs text-gray-500 hover:bg-gray-100 rounded-lg min-w-[48px] text-center">{Math.round(zoom * 100)}%</button>
        <button onClick={handleZoomIn}    className="w-7 h-7 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded-lg font-medium text-lg">+</button>
      </div>

      {/* Zone mode banner */}
      {zoneMode && (
        <div className="absolute top-3 left-3 z-10 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-1.5">
          <p className="text-xs text-indigo-700 font-medium">{t('zoneBanner', { hint: zoneTool === 'rect' ? t('zoneRect') : zoneTool === 'polygon' ? t('zonePoly') : t('zoneSelect') })}</p>
        </div>
      )}

      {/* A group is selected: turn it in 15° steps (the handle on the canvas turns it freely) */}
      {!isGuestMode && !zoneMode && !viewOnly && selectedObjectIds.length > 1 && (
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2 py-1 shadow-sm">
          <span className="px-1 text-xs text-gray-500">{t('selectedCount', { n: selectedObjectIds.length })}</span>
          <button type="button" onClick={() => useLayoutStore.getState().rotateObjects(groupIds(selectedObjectIds), -15)} title={t('turnLeft')} aria-label={t('turnLeft')} className="h-7 rounded-md px-2 text-xs text-gray-600 hover:bg-gray-100">⟲ 15°</button>
          <button type="button" onClick={() => useLayoutStore.getState().rotateObjects(groupIds(selectedObjectIds), 15)} title={t('turnRight')} aria-label={t('turnRight')} className="h-7 rounded-md px-2 text-xs text-gray-600 hover:bg-gray-100">⟳ 15°</button>
        </div>
      )}

      {/* Seating plan banner */}
      {isGuestMode && (
        <div className="absolute top-3 left-3 z-10 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
          <p className="text-xs text-amber-700 font-medium">{t('guestBanner')}</p>
        </div>
      )}

      <div
        ref={containerRef}
        className="w-full h-full overflow-hidden bg-gray-100"
        onDrop={handleDrop}
        onDragOver={(e) => e.preventDefault()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Stage
          ref={stageRef}
          width={stageSize.width}
          height={stageSize.height}
          scaleX={zoom}
          scaleY={zoom}
          x={stagePos.x}
          y={stagePos.y}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onClick={handleStageClick}
          onDblClick={handleStageDblClick}
        >
          <Layer>
            {/* Canvas background */}
            <Rect x={0} y={0} width={totalWidth} height={totalHeight} fill="#f3f4f6" />

            {/* Room floor — traced wall boundary from the venue manager's floor plan
                once it exists, otherwise the legacy rectangle so older/unconfigured
                rooms keep rendering exactly as before. */}
            {hasTracedBoundary ? (
              <>
                {/* Image, boundary line, and obstacles are all positioned in the
                    same absolute canvas-px space as renderObject (roomOffsetX/Y +
                    cm→px), so no extra Group offset is needed here — nesting one
                    would double-apply the offset already baked into boundaryPolygonPx. */}
                {floorPlanImage && (
                  <KonvaImage
                    image={floorPlanImage}
                    x={roomOffsetX} y={roomOffsetY}
                    width={floorPlanWidthPx} height={floorPlanDepthPx}
                    opacity={0.5} listening={false}
                  />
                )}
                <Line
                  points={boundaryPolygonPx.flatMap((p) => [p.x, p.y])}
                  closed
                  fill={floorPlanImage ? undefined : '#ffffff'}
                  stroke="#374151"
                  strokeWidth={4}
                  shadowColor="rgba(0,0,0,0.15)" shadowBlur={10} shadowOffsetX={2} shadowOffsetY={2}
                  listening={false}
                />
                {obstacles.map((o) => (
                  <ObstacleRender key={o.id} obstacle={o} roomOffsetX={roomOffsetX} roomOffsetY={roomOffsetY} />
                ))}
              </>
            ) : (
              <Rect
                x={roomOffsetX} y={roomOffsetY}
                width={roomWidthPx} height={roomDepthPx}
                fill="#ffffff" stroke="#374151" strokeWidth={3}
                shadowColor="rgba(0,0,0,0.15)" shadowBlur={10} shadowOffsetX={2} shadowOffsetY={2}
              />
            )}

            {/* Room label */}
            <Text x={roomOffsetX + 8} y={roomOffsetY + 8} text={roomName} fontSize={11} fill="#9ca3af" />

            {!exporting && renderGrid()}
            {/* Zones sit under the furniture like painted floor areas */}
            <ZoneOverlay
              zones={zones}
              editable={zoneMode && !exporting}
              selectedZoneId={exporting ? null : selectedZoneId}
              toPx={cmToCanvasPx}
              toCm={canvasPxToCm}
              pxPerCm={BASE_SCALE}
              onSelect={(id) => onZoneSelect?.(id)}
              onChangeLocal={(id, shape) => onZoneChangeLocal?.(id, shape)}
              onCommit={(id) => onZoneCommit?.(id)}
              draft={zoneDraft}
              draftColor={zoneDraftColor}
            />
            {layoutObjects.map(renderObject)}
            {[...firstChairOfBlock.entries()].map(renderBlockMarker)}

            {/* Drag-selection rectangle */}
            {selectionRect && !exporting && (
              <Rect
                x={selectionRect.x} y={selectionRect.y}
                width={selectionRect.w} height={selectionRect.h}
                fill="rgba(99, 102, 241, 0.08)" stroke="#6366f1" strokeWidth={1}
                dash={[4, 3]} listening={false}
              />
            )}

            <Transformer ref={transformerRef} visible={!exporting} rotateEnabled={true} resizeEnabled={false} enabledAnchors={[]} />
          </Layer>
        </Stage>
      </div>

      {/* Table note tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 max-w-[280px] bg-gray-900 text-white text-xs rounded-lg px-3 py-2 shadow-lg pointer-events-none whitespace-pre-wrap leading-relaxed"
          style={{ left: tooltip.x + 16, top: tooltip.y - 8 }}
        >
          {tooltip.text}
        </div>
      )}
    </div>
  )
}

/** Read-only render of a venue-defined obstacle (pillar/column/planter) on the Planner's canvas. */
function ObstacleRender({
  obstacle,
  roomOffsetX,
  roomOffsetY,
}: {
  obstacle: ObstacleShape
  roomOffsetX: number
  roomOffsetY: number
}) {
  const toPx = (p: Point2D) => ({
    x: cmToPixels(p.x, BASE_SCALE) + roomOffsetX,
    y: cmToPixels(p.y, BASE_SCALE) + roomOffsetY,
  })
  const shared = { fill: 'rgba(120,113,108,0.35)', stroke: '#78716c', strokeWidth: 1.5, listening: false }

  if (obstacle.type === 'circle') {
    const c = toPx(obstacle.center)
    return <Circle x={c.x} y={c.y} radius={cmToPixels(obstacle.radiusCm, BASE_SCALE)} {...shared} />
  }
  if (obstacle.type === 'rect') {
    const c = toPx(obstacle.center)
    const wPx = cmToPixels(obstacle.widthCm, BASE_SCALE)
    const dPx = cmToPixels(obstacle.depthCm, BASE_SCALE)
    return (
      <Group x={c.x} y={c.y} rotation={obstacle.rotationDeg}>
        <Rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} {...shared} />
      </Group>
    )
  }
  const pointsPx = obstacle.points.map(toPx)
  return <Line points={pointsPx.flatMap((p) => [p.x, p.y])} closed {...shared} />
}