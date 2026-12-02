'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { Stage, Layer, Rect, Circle, Text, Line, Group, Transformer, Image as KonvaImage } from 'react-konva'
import { useLayoutStore } from '@/stores/layoutStore'
import { useGuestStore } from '@/stores/guestStore'
import { cmToPixels, pixelsToCm, snapToGrid, generateId } from '@/lib/utils/coordinates'
import TableSettingGlyphs from './TableSettingGlyphs'
import { LayoutObject, ObstacleShape, Point2D, ProjectZone } from '@/types'
import ZoneOverlay, { type ZoneDraft } from '@/components/zones/ZoneOverlay'
import type { ZoneTool } from '@/lib/zones'
import { DbCatalogItem, DbRoom } from '@/types/db'
import Konva from 'konva'
import { flattenForJpg, type ExportBranding } from '@/lib/pdfExport/jpgLogo'
import { mirrorDragRound, mirrorDragRect, rotateChairsWithTable, reassignChairEdge, getTableChairConfig } from '@/lib/utils/seating'
import { setCanvasBridge, type DemoSpot } from '@/lib/tour/bridge'
import { findNearestValidAlongPath, getFootprintCorners, validateFootprint } from '@/lib/utils/geometry'

const BASE_SCALE = 2
const CANVAS_PADDING = 60
const MIN_ZOOM = 0.1
const MAX_ZOOM = 3

type Props = {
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
    if (selectedObjectId && !isGuestMode && !zoneMode && !viewOnly) {
      const shape = stageRef.current.findOne(`#${selectedObjectId}`)
      if (shape) {
        transformerRef.current.nodes([shape])
        transformerRef.current.getLayer()?.batchDraw()
      }
    } else {
      transformerRef.current.nodes([])
      transformerRef.current.getLayer()?.batchDraw()
    }
  }, [selectedObjectId, isGuestMode, zoneMode, viewOnly])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't hijack keys while typing in a zone name / note field.
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (zoneMode) {
        if (e.key === 'Escape') { setZoneDraft(null); zoneRectStart.current = null; onZoneSelect?.(null) }
        if ((e.key === 'Delete' || e.key === 'Backspace') && selectedZoneId) onZoneDelete?.(selectedZoneId)
        return
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && (selectedObjectIds.length > 0 || selectedObjectId) && !isGuestMode && !viewOnly) {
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
  }, [selectedObjectIds, selectedObjectId, deleteSelection, isGuestMode, viewOnly, zoneMode, selectedZoneId, onZoneDelete, onZoneSelect])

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
            setSelectedObjectIds(selected.map((o) => o.id))
          }
        }
      }
      isSelecting.current = false
      selectionStart.current = null
      setSelectionRect(null)
    }
  }

  /** Snaps a candidate drop position (canvas px) for the dragged table/item to the boundary (see effectiveBoundaryCm) and obstacles. Rotation-aware. */
  const resolveDragPosition = (
    xPx: number,
    yPx: number,
    widthCm: number,
    depthCm: number,
    rotationDeg: number,
    fallbackCm: { x: number; y: number },
  ) => {
    const candidateCm = {
      x: pixelsToCm(xPx - roomOffsetX, BASE_SCALE),
      y: pixelsToCm(yPx - roomOffsetY, BASE_SCALE),
    }
    const resolvedCm = findNearestValidAlongPath(
      fallbackCm, candidateCm, widthCm, depthCm, rotationDeg, effectiveBoundaryCm, obstacles,
    )
    return {
      x: cmToPixels(resolvedCm.x, BASE_SCALE) + roomOffsetX,
      y: cmToPixels(resolvedCm.y, BASE_SCALE) + roomOffsetY,
    }
  }

  /**
   * Same snap as `resolveDragPosition`, but in cm and keyed by object id. Used for every other position written during a drag
   * (chair pairs, reassigned chairs, table→chair cascade, multi-select). `fromCm` defaults to the object's stored position.
   * Returns `candidateCm` unchanged only if the object or its catalog item isn't found.
   */
  const snapPositionToRoom = (
    objectId: string,
    candidateCm: { x: number; y: number },
    rotationDegOverride?: number,
    fromCmOverride?: { x: number; y: number },
  ): { x: number; y: number } => {
    const target = layoutObjects.find((o) => o.id === objectId)
    if (!target) return candidateCm
    const targetCatalogItem = catalogItems.find((i) => i.id === target.catalogItemId)
    const widthCm = targetCatalogItem?.width_cm ?? 50
    const depthCm = targetCatalogItem?.depth_cm ?? 50
    const rotationDeg = rotationDegOverride ?? target.rotationDeg ?? 0
    const fromCm = fromCmOverride ?? target.positionCm
    return findNearestValidAlongPath(fromCm, candidateCm, widthCm, depthCm, rotationDeg, effectiveBoundaryCm, obstacles)
  }

  /**
   * Group move: finds the largest scale t∈[0,1] of the requested delta at which EVERY selected footprint stays valid.
   * One shared t keeps the group rigid and stops it together.
   */
  const resolveGroupDelta = (
    ids: string[],
    startPositions: Map<string, { x: number; y: number }>,
    deltaCm: { x: number; y: number },
  ): number => {
    const isValidAt = (t: number) => {
      for (const id of ids) {
        const start = startPositions.get(id)
        const memberObj = layoutObjects.find((o) => o.id === id)
        if (!start || !memberObj) continue
        const item = catalogItems.find((i) => i.id === memberObj.catalogItemId)
        const widthCm = item?.width_cm ?? 50
        const depthCm = item?.depth_cm ?? 50
        const rotationDeg = memberObj.rotationDeg ?? 0
        const pos = { x: start.x + deltaCm.x * t, y: start.y + deltaCm.y * t }
        const footprint = getFootprintCorners(pos, widthCm, depthCm, rotationDeg)
        if (!validateFootprint(footprint, effectiveBoundaryCm, obstacles).valid) return false
      }
      return true
    }
    if (isValidAt(1)) return 1
    if (!isValidAt(0)) return 0 // group already invalid at its start position — don't move it further into trouble
    let validT = 0
    let invalidT = 1
    for (let i = 0; i < 14; i++) {
      const midT = (validT + invalidT) / 2
      if (isValidAt(midT)) validT = midT
      else invalidT = midT
    }
    return validT
  }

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

    const handleDragMove = (e: Konva.KonvaEventObject<DragEvent>) => {
      if (isGuestMode) return
      const store = useLayoutStore.getState()
      const currentSelectedIds = store.selectedObjectIds

      if (currentSelectedIds.length > 1 && currentSelectedIds.includes(obj.id)) {
        const currentXPx = e.target.x()
        const currentYPx = e.target.y()
        const currentXCm = pixelsToCm(currentXPx - roomOffsetX, BASE_SCALE)
        const currentYCm = pixelsToCm(currentYPx - roomOffsetY, BASE_SCALE)
        const startPos = multiDragStartPositions.current.get(obj.id)
        const startCm = multiDragStartPosCm.current
        if (startPos && startCm) {
          const deltaCmX = currentXCm - startCm.x
          const deltaCmY = currentYCm - startCm.y
          const allObjects = store.layoutObjects
          const moveFraction = resolveGroupDelta(currentSelectedIds, multiDragStartPositions.current, { x: deltaCmX, y: deltaCmY })
          if (moveFraction < 1) {
            // Cap the dragged object's own on-screen position too, so it
            // doesn't visually outrun the rest of the group once the group
            // as a whole has hit a wall/obstacle.
            const cappedCm = { x: startCm.x + deltaCmX * moveFraction, y: startCm.y + deltaCmY * moveFraction }
            e.target.position({
              x: cmToPixels(cappedCm.x, BASE_SCALE) + roomOffsetX,
              y: cmToPixels(cappedCm.y, BASE_SCALE) + roomOffsetY,
            })
          }
          currentSelectedIds.forEach((id) => {
            if (id === obj.id) return
            const other = allObjects.find((o) => o.id === id)
            const otherStart = multiDragStartPositions.current.get(id)
            if (!other || !otherStart) return
            store.updateObject(id, { positionCm: { x: otherStart.x + deltaCmX * moveFraction, y: otherStart.y + deltaCmY * moveFraction } })
          })
        }
        return
      }

      if (!isChair || !parentTable || !parentTableItem) return
      const existingChairs = layoutObjects.filter((o) => o.isChairFor === parentTable.id)
      const currentX = e.target.x()
      const currentY = e.target.y()
      const mirrorOn = parentTable.mirrorEnabled ?? true

      if (parentIsRound) {
        const chairCatalogItem = catalogItems.find((i) => i.id === obj.catalogItemId)
        const gapCm = 5
        const distanceFromCenter = parentTableItem.width_cm / 2 + gapCm + (chairCatalogItem?.depth_cm ?? 45) / 2
        const currentXCm = pixelsToCm(currentX - roomOffsetX, BASE_SCALE)
        const currentYCm = pixelsToCm(currentY - roomOffsetY, BASE_SCALE)
        const dx = currentXCm - parentTable.positionCm.x
        const dy = currentYCm - parentTable.positionCm.y
        const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI
        const angleRad = (angleDeg * Math.PI) / 180
        const lockedXCm = parentTable.positionCm.x + distanceFromCenter * Math.cos(angleRad)
        const lockedYCm = parentTable.positionCm.y + distanceFromCenter * Math.sin(angleRad)
        // Live-snap the dragged chair too, always searching from obj.positionCm (stable for the whole gesture, since round-chair position is only stored on drop).
        const snappedRoundChair = snapPositionToRoom(obj.id, { x: lockedXCm, y: lockedYCm }, angleDeg + 90)
        e.target.position({
          x: cmToPixels(snappedRoundChair.x, BASE_SCALE) + roomOffsetX,
          y: cmToPixels(snappedRoundChair.y, BASE_SCALE) + roomOffsetY,
        })
        updateObject(obj.id, { rotationDeg: angleDeg + 90 })
        if (existingChairs.length % 2 === 0 && mirrorOn) {
          const updated = mirrorDragRound(obj.id, angleDeg, parentTable, parentTableItem.width_cm, chairCatalogItem?.depth_cm ?? 45, existingChairs)
          updated.forEach((chair) => {
            if (chair.id === obj.id) return
            updateObject(chair.id, {
              positionCm: snapPositionToRoom(chair.id, chair.positionCm, chair.rotationDeg),
              rotationDeg: chair.rotationDeg,
            })
          })
        }
      } else {
        const currentXCm = pixelsToCm(currentX - roomOffsetX, BASE_SCALE)
        const currentYCm = pixelsToCm(currentY - roomOffsetY, BASE_SCALE)
        const chairCatalogItem = catalogItems.find((i) => i.id === obj.catalogItemId)
        if (mirrorOn) {
          const updated = mirrorDragRect(obj, { x: currentXCm, y: currentYCm }, parentTable, parentTableItem.width_cm, parentTableItem.depth_cm, chairCatalogItem?.depth_cm ?? 45, existingChairs)
          updated.forEach((chair) => {
            const snapped = snapPositionToRoom(chair.id, chair.positionCm, chair.rotationDeg)
            if (chair.id === obj.id) e.target.position({ x: cmToPixels(snapped.x, BASE_SCALE) + roomOffsetX, y: cmToPixels(snapped.y, BASE_SCALE) + roomOffsetY })
            updateObject(chair.id, { positionCm: snapped })
          })
        } else {
          rawDragPosCm.current = { x: currentXCm, y: currentYCm }
          const halfW = parentTableItem.width_cm / 2
          const halfD = parentTableItem.depth_cm / 2
          const gapCm = 5
          const distLong = halfD + gapCm + (chairCatalogItem?.depth_cm ?? 45) / 2
          const distShort = halfW + gapCm + (chairCatalogItem?.depth_cm ?? 45) / 2
          const tableRot = parentTable.rotationDeg ?? 0
          const tx = parentTable.positionCm.x
          const ty = parentTable.positionCm.y
          const edge = obj.chairEdge as 'top' | 'bottom' | 'left' | 'right'
          const cos = Math.cos((-tableRot * Math.PI) / 180)
          const sin = Math.sin((-tableRot * Math.PI) / 180)
          const dx = currentXCm - tx
          const dy = currentYCm - ty
          const ux = tx + dx * cos - dy * sin
          const uy = ty + dx * sin + dy * cos
          let lockedU: { x: number; y: number }
          if (edge === 'top')         lockedU = { x: Math.max(tx - halfW, Math.min(tx + halfW, ux)), y: ty - distLong }
          else if (edge === 'bottom') lockedU = { x: Math.max(tx - halfW, Math.min(tx + halfW, ux)), y: ty + distLong }
          else if (edge === 'left')   lockedU = { x: tx - distShort, y: Math.max(ty - halfD, Math.min(ty + halfD, uy)) }
          else                        lockedU = { x: tx + distShort, y: Math.max(ty - halfD, Math.min(ty + halfD, uy)) }
          const cos2 = Math.cos((tableRot * Math.PI) / 180)
          const sin2 = Math.sin((tableRot * Math.PI) / 180)
          const dx2 = lockedU.x - tx
          const dy2 = lockedU.y - ty
          const lockedXCm = tx + dx2 * cos2 - dy2 * sin2
          const lockedYCm = ty + dx2 * sin2 + dy2 * cos2
          const snapped = snapPositionToRoom(obj.id, { x: lockedXCm, y: lockedYCm })
          e.target.position({ x: cmToPixels(snapped.x, BASE_SCALE) + roomOffsetX, y: cmToPixels(snapped.y, BASE_SCALE) + roomOffsetY })
          updateObject(obj.id, { positionCm: snapped })
        }
      }
    }

    const handleDragEnd = (e: Konva.KonvaEventObject<DragEvent>) => {
      if (isGuestMode) return
      const store = useLayoutStore.getState()
      const currentSelectedIds = store.selectedObjectIds

      if (currentSelectedIds.length > 1 && currentSelectedIds.includes(obj.id)) {
        const currentXPx = e.target.x()
        const currentYPx = e.target.y()
        const currentXCm = pixelsToCm(currentXPx - roomOffsetX, BASE_SCALE)
        const currentYCm = pixelsToCm(currentYPx - roomOffsetY, BASE_SCALE)
        const startCm = multiDragStartPosCm.current
        const startPos = multiDragStartPositions.current.get(obj.id)
        if (startCm && startPos) {
          const deltaCmX = currentXCm - startCm.x
          const deltaCmY = currentYCm - startCm.y
          const allObjects = store.layoutObjects
          const moveFraction = resolveGroupDelta(currentSelectedIds, multiDragStartPositions.current, { x: deltaCmX, y: deltaCmY })
          if (moveFraction < 1) {
            const cappedCm = { x: startCm.x + deltaCmX * moveFraction, y: startCm.y + deltaCmY * moveFraction }
            e.target.position({
              x: cmToPixels(cappedCm.x, BASE_SCALE) + roomOffsetX,
              y: cmToPixels(cappedCm.y, BASE_SCALE) + roomOffsetY,
            })
          }
          currentSelectedIds.forEach((id) => {
            const other = allObjects.find((o) => o.id === id)
            const otherStart = multiDragStartPositions.current.get(id)
            if (!other || !otherStart) return
            store.updateObject(id, { positionCm: { x: otherStart.x + deltaCmX * moveFraction, y: otherStart.y + deltaCmY * moveFraction } })
          })
        }
        multiDragStartPositions.current.clear()
        multiDragStartPosCm.current = null
        return
      }

      let newX = e.target.x()
      let newY = e.target.y()
      if (snapEnabled && !isChair) {
        newX = snapToGrid(newX - roomOffsetX, gridSizePx) + roomOffsetX
        newY = snapToGrid(newY - roomOffsetY, gridSizePx) + roomOffsetY
      }
      const clamped = resolveDragPosition(
        newX, newY,
        catalogItem?.width_cm ?? 50, catalogItem?.depth_cm ?? 50,
        obj.rotationDeg ?? 0,
        obj.positionCm,
      )
      e.target.position(clamped)
      const newPosCm = { x: pixelsToCm(clamped.x - roomOffsetX, BASE_SCALE), y: pixelsToCm(clamped.y - roomOffsetY, BASE_SCALE) }

      if (isChair && parentTable && parentTableItem) {
        const existingChairs = layoutObjects.filter((o) => o.isChairFor === parentTable.id)
        const isEven = existingChairs.length % 2 === 0
        const mirrorOn = parentTable.mirrorEnabled ?? true
        if (parentIsRound) {
          const dx = newPosCm.x - parentTable.positionCm.x
          const dy = newPosCm.y - parentTable.positionCm.y
          const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI
          const chairCatalogItem = catalogItems.find((i) => i.id === obj.catalogItemId)
          if (isEven && mirrorOn) {
            const updated = mirrorDragRound(obj.id, angleDeg, parentTable, parentTableItem.width_cm, chairCatalogItem?.depth_cm ?? 45, existingChairs)
            updated.forEach((chair) =>
              updateObject(chair.id, {
                positionCm: snapPositionToRoom(chair.id, chair.positionCm, chair.rotationDeg),
                rotationDeg: chair.rotationDeg,
              }),
            )
          } else {
            const gapCm = 5
            const distanceFromCenter = parentTableItem.width_cm / 2 + gapCm + (chairCatalogItem?.depth_cm ?? 45) / 2
            const angleRad = (angleDeg * Math.PI) / 180
            const roundChairPos = {
              x: parentTable.positionCm.x + distanceFromCenter * Math.cos(angleRad),
              y: parentTable.positionCm.y + distanceFromCenter * Math.sin(angleRad),
            }
            updateObject(obj.id, {
              positionCm: snapPositionToRoom(obj.id, roundChairPos, angleDeg + 90),
              rotationDeg: angleDeg + 90,
            })
          }
        } else {
          const chairCatalogItem = catalogItems.find((i) => i.id === obj.catalogItemId)
          const reassignPos = rawDragPosCm.current ?? newPosCm
          rawDragPosCm.current = null
          const reassigned = reassignChairEdge(obj, reassignPos, parentTable, parentTableItem.width_cm, parentTableItem.depth_cm, chairCatalogItem?.depth_cm ?? 45, existingChairs)
          const draggedResult = reassigned.find((c) => c.id === obj.id)
          const edgeChanged = draggedResult?.chairEdge !== obj.chairEdge
          if (edgeChanged) {
            reassigned.forEach((chair) =>
              updateObject(chair.id, {
                positionCm: snapPositionToRoom(chair.id, chair.positionCm, chair.rotationDeg),
                rotationDeg: chair.rotationDeg,
                chairEdge: chair.chairEdge,
              }),
            )
            const draggedFinal = reassigned.find((c) => c.id === obj.id)!
            const draggedSnapped = snapPositionToRoom(obj.id, draggedFinal.positionCm, draggedFinal.rotationDeg)
            e.target.position({ x: cmToPixels(draggedSnapped.x, BASE_SCALE) + roomOffsetX, y: cmToPixels(draggedSnapped.y, BASE_SCALE) + roomOffsetY })
          } else if (isEven && mirrorOn) {
            const updated = mirrorDragRect(obj, newPosCm, parentTable, parentTableItem.width_cm, parentTableItem.depth_cm, chairCatalogItem?.depth_cm ?? 45, existingChairs)
            updated.forEach((chair) => updateObject(chair.id, { positionCm: snapPositionToRoom(chair.id, chair.positionCm) }))
          } else {
            updateObject(obj.id, { positionCm: snapPositionToRoom(obj.id, newPosCm) })
          }
        }
        return
      }

      updateObject(obj.id, { positionCm: newPosCm })
      if (obj.chairIds && obj.chairIds.length > 0) {
        const existingChairs = layoutObjects.filter((o) => o.isChairFor === obj.id)
        if (existingChairs.length > 0) {
          const deltaX = newPosCm.x - obj.positionCm.x
          const deltaY = newPosCm.y - obj.positionCm.y
          existingChairs.forEach((chair) => {
            const candidateCm = { x: chair.positionCm.x + deltaX, y: chair.positionCm.y + deltaY }
            updateObject(chair.id, { positionCm: snapPositionToRoom(chair.id, candidateCm) })
          })
        }
      }
    }

    const handleDragStart = (e: Konva.KonvaEventObject<DragEvent>) => {
      if (isGuestMode || viewOnly) { e.target.stopDrag(); return }
      const store = useLayoutStore.getState()
      const currentSelectedIds = store.selectedObjectIds
      if (currentSelectedIds.length > 1 && currentSelectedIds.includes(obj.id)) {
        multiDragStartPositions.current.clear()
        const allObjects = store.layoutObjects
        currentSelectedIds.forEach((id) => {
          const o = allObjects.find((lo) => lo.id === id)
          if (o) multiDragStartPositions.current.set(id, { x: o.positionCm.x, y: o.positionCm.y })
        })
        multiDragStartPosCm.current = {
          x: pixelsToCm(e.target.x() - roomOffsetX, BASE_SCALE),
          y: pixelsToCm(e.target.y() - roomOffsetY, BASE_SCALE),
        }
      }
    }

    const handleTransformEnd = (e: Konva.KonvaEventObject<Event>) => {
      const newRotation = e.target.rotation()
      const oldRotation = obj.rotationDeg
      updateObject(obj.id, { rotationDeg: newRotation })
      if (obj.chairIds && obj.chairIds.length > 0) {
        const existingChairs = layoutObjects.filter((o) => o.isChairFor === obj.id)
        if (existingChairs.length > 0) {
          rotateChairsWithTable(obj, newRotation, oldRotation, existingChairs)
            .forEach((chair) => updateObject(chair.id, { positionCm: chair.positionCm, rotationDeg: chair.rotationDeg }))
        }
      }
    }

    const handleClick = (e: Konva.KonvaEventObject<Event>) => {
      if (isGuestMode && isChair) {
        const box = stageRef.current?.container().getBoundingClientRect()
        const chairRect = e.currentTarget.getClientRect()
        onChairClickInGuestMode?.(obj.id, box ? { left: box.left + chairRect.x, top: box.top + chairRect.y, width: chairRect.width, height: chairRect.height } : undefined)
        return
      }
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

  /** Places a catalogue item at a room position (cm): what a drop does. Also used by the tour's demo. False if refused. */
  const placeCatalogItem = (item: DbCatalogItem, candidateCm: Point2D): boolean => {
    const widthCm = item.width_cm ?? 50
    const depthCm = item.depth_cm ?? 50

    // A new table has no setup to lose, so a drop outside the boundary or inside an obstacle is refused (no table, no chair-count popover).
    const footprint = getFootprintCorners(candidateCm, widthCm, depthCm, 0)
    const { valid } = validateFootprint(footprint, effectiveBoundaryCm, obstacles)
    if (!valid) return false
    const placedCm = candidateCm

    const placedPx = { x: cmToPixels(placedCm.x, BASE_SCALE) + roomOffsetX, y: cmToPixels(placedCm.y, BASE_SCALE) + roomOffsetY }
    const snappedX = snapEnabled ? snapToGrid(placedPx.x - roomOffsetX, gridSizePx) + roomOffsetX : placedPx.x
    const snappedY = snapEnabled ? snapToGrid(placedPx.y - roomOffsetY, gridSizePx) + roomOffsetY : placedPx.y
    const newObject: LayoutObject = {
      id: generateId(),
      catalogItemId: item.id,
      positionCm: { x: pixelsToCm(snappedX - roomOffsetX, BASE_SCALE), y: pixelsToCm(snappedY - roomOffsetY, BASE_SCALE) },
      rotationDeg: 0,
      quantity: 1,
    }
    if (item.category === 'tables' && onTableDropped) onTableDropped(newObject, item)
    else addObject(newObject)
    return true
  }

  /**
   * For the tour's demo: a dining table from the catalogue and a free spot for it, searched in rings outwards from the
   * middle of the room. The spot leaves room for chairs, stays clear of what's placed and is visible on screen.
   */
  const findTableSpot = (avoid?: { left: number; top: number; right: number; bottom: number }): DemoSpot | null => {
    const stage = stageRef.current
    if (!stage) return null
    const tables = catalogItems.filter((i) => i.category === 'tables' && getTableChairConfig(i.name).acceptsChairs)
    const item = tables.find((i) => i.name === 'Round Dinner Table (180cm)')
      ?? tables.find((i) => getTableChairConfig(i.name).maxChairs >= 8)
      ?? tables[0]
    if (!item) return null
    const chairs = Math.min(8, getTableChairConfig(item.name).maxChairs)
    const w = item.width_cm ?? 50
    const d = item.depth_cm ?? 50
    const chairRoom = 70
    const itemById = new Map(catalogItems.map((i) => [i.id, i]))
    const placed = layoutObjects.map((o) => {
      const it = itemById.get(o.catalogItemId)
      return { x: o.positionCm.x, y: o.positionCm.y, r: Math.max(it?.width_cm ?? 50, it?.depth_cm ?? 50) / 2 }
    })
    const need = Math.max(w, d) / 2 + chairRoom
    const xs = effectiveBoundaryCm.map((p) => p.x)
    const ys = effectiveBoundaryCm.map((p) => p.y)
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
    const box = stage.container().getBoundingClientRect()
    const inset = 40
    for (let r = 0; r <= span; r += 50) {
      const n = r === 0 ? 1 : Math.max(8, Math.round((2 * Math.PI * r) / 50))
      for (let k = 0; k < n; k++) {
        const a = (2 * Math.PI * k) / n
        const cm = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
        const roomy = getFootprintCorners(cm, w + 2 * chairRoom, d + 2 * chairRoom, 0)
        if (!validateFootprint(roomy, effectiveBoundaryCm, obstacles).valid) continue
        if (placed.some((p) => Math.hypot(p.x - cm.x, p.y - cm.y) < need + p.r)) continue
        const client = {
          x: box.left + stagePosRef.current.x + (cmToPixels(cm.x, BASE_SCALE) + roomOffsetX) * zoomRef.current,
          y: box.top + stagePosRef.current.y + (cmToPixels(cm.y, BASE_SCALE) + roomOffsetY) * zoomRef.current,
        }
        if (client.x < box.left + inset || client.x > box.right - inset || client.y < box.top + inset || client.y > box.bottom - inset) continue
        if (avoid && client.x > avoid.left - 30 && client.x < avoid.right + 30 && client.y > avoid.top - 30 && client.y < avoid.bottom + 30) continue
        return { item, chairs, cm, client }
      }
    }
    return null
  }

  // The tour's "place a table" demo works through these (lib/tour/bridge.ts). Refreshed every render so they see current state.
  useEffect(() => {
    if (viewOnly || isGuestMode || zoneMode) return
    setCanvasBridge({ findTableSpot, placeAt: placeCatalogItem })
    return () => setCanvasBridge(null)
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