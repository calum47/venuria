'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Stage, Layer, Image as KonvaImage, Line, Circle, Rect, Group } from 'react-konva'
import Konva from 'konva'
import { ObstacleShape, Point2D } from '@/types'
import { DbRoom } from '@/types/db'
import { distanceCm } from '@/lib/utils/geometry'
import {
  uploadRoomFloorPlan,
  updateRoomCalibration,
  updateRoomBoundary,
  updateRoomObstacles,
  newObstacleId,
} from '@/lib/supabase/queries'

type Tool = 'view' | 'calibrate' | 'boundary' | 'obstacle-rect' | 'obstacle-circle' | 'obstacle-polygon'

type Props = {
  venueId: string
  room: DbRoom
  onRoomUpdated: (room: DbRoom) => void
}

const STAGE_PADDING = 40
const MIN_ZOOM = 0.1
const MAX_ZOOM = 3
const FRAME_MAX_HEIGHT = 600

/**
 * NOTE: the parent (RoomFloorPlanManager) renders this with `key={room.id}`,
 * so React fully remounts it on room switch — that's what resets boundaryDraft/
 * obstaclesDraft/tool/etc back to this room's values instead of carrying over
 * the previous room's in-progress edits. Don't remove the key without adding
 * back an explicit reset path.
 */
export default function FloorPlanEditor({ venueId, room, onRoomUpdated }: Props) {
  const t = useTranslations('Venue')
  const [tool, setTool] = useState<Tool>('view')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [zoom, setZoom] = useState(1)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Working copies — only written back to Supabase on explicit Save, so a venue
  // manager can trace/adjust a shape without every point round-tripping the DB.
  const [boundaryDraft, setBoundaryDraft] = useState<Point2D[]>(
    (room.floor_polygon as Point2D[]) ?? [],
  )
  const [obstaclesDraft, setObstaclesDraft] = useState<ObstacleShape[]>(room.obstacles ?? [])
  const [inProgressPolygon, setInProgressPolygon] = useState<Point2D[]>([])
  const [calibrationLine, setCalibrationLine] = useState<Point2D[]>([])
  const [calibrationInputCm, setCalibrationInputCm] = useState('')

  // Loaded image keyed by the url it was loaded for — see the equivalent
  // pattern in FloorPlanCanvas.tsx for why (avoids a synchronous setState in
  // the effect body just to clear a stale image).
  const [loadedImage, setLoadedImage] = useState<{ url: string; img: HTMLImageElement } | null>(null)
  useEffect(() => {
    const url = room.floor_plan_image_url
    if (!url) return
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.src = url
    img.onload = () => setLoadedImage({ url, img })
  }, [room.floor_plan_image_url])
  const image = loadedImage?.url === room.floor_plan_image_url ? loadedImage.img : null

  // Image is displayed at a fixed px-per-screen-px scale of 1 (natural size,
  // scrollable) — the underlying coordinate system is the image's own pixel
  // grid. cm values are derived from px via room.cm_per_px on save/read.
  const imageWidthPx = room.floor_plan_image_width_px ?? image?.naturalWidth ?? 0
  const imageHeightPx = room.floor_plan_image_height_px ?? image?.naturalHeight ?? 0
  const cmPerPx = room.cm_per_px

  // Fit the whole plan into the visible frame (centred, as large as it allows), like the planner editor.
  // Done once per room / uploaded image; after that the zoom buttons are the manager's.
  const [frameEl, setFrameEl] = useState<HTMLDivElement | null>(null)
  const [frameWidth, setFrameWidth] = useState(0)
  useEffect(() => {
    if (!frameEl) return
    const measure = () => setFrameWidth(frameEl.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(frameEl)
    return () => ro.disconnect()
  }, [frameEl])

  const fitZoom = useCallback((): number | null => {
    if (frameWidth < 50 || !imageWidthPx || !imageHeightPx) return null
    const z = Math.min(
      frameWidth / (imageWidthPx + STAGE_PADDING * 2),
      (FRAME_MAX_HEIGHT - 2) / (imageHeightPx + STAGE_PADDING * 2),
    )
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor(z * 100) / 100))
  }, [frameWidth, imageWidthPx, imageHeightPx])

  const fittedKey = useRef<string | null>(null)
  useEffect(() => {
    const z = fitZoom()
    const key = `${room.id}:${imageWidthPx}x${imageHeightPx}`
    if (z === null || fittedKey.current === key) return
    fittedKey.current = key
    setZoom(z)
  }, [fitZoom, room.id, imageWidthPx, imageHeightPx])

  // ─── Upload ────────────────────────────────────────────────────────────────

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      if (file.type !== 'image/png') {
        setError(t('fpPngOnly'))
        return
      }
      setError(null)
      setUploading(true)
      try {
        const dims = await new Promise<{ w: number; h: number }>((resolve, reject) => {
          const img = new window.Image()
          img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight })
          img.onerror = () => reject(new Error(t('fpImageDims')))
          img.src = URL.createObjectURL(file)
        })
        await uploadRoomFloorPlan(venueId, room.id, file, dims.w, dims.h)
        onRoomUpdated({
          ...room,
          floor_plan_image_url: URL.createObjectURL(file), // optimistic; replaced by parent refetch
          floor_plan_image_width_px: dims.w,
          floor_plan_image_height_px: dims.h,
          cm_per_px: null,
          floor_polygon: [],
          obstacles: [],
        })
        setBoundaryDraft([])
        setObstaclesDraft([])
        setTool('calibrate')
      } catch (err) {
        setError(err instanceof Error ? err.message : t('fpUploadFailed'))
      } finally {
        setUploading(false)
        if (fileInputRef.current) fileInputRef.current.value = ''
      }
    },
    [venueId, room, onRoomUpdated, t],
  )

  // ─── Stage click handling per active tool ───────────────────────────────────

  /**
   * getPointerPosition() returns the mouse position in Stage-space (raw canvas
   * pixels, BEFORE the Stage's own scaleX/scaleY zoom transform is undone —
   * Konva does not do that for you), and everything we draw lives inside
   * <Layer x={STAGE_PADDING} y={STAGE_PADDING}>. So a raw stage position needs
   * dividing by the current zoom, then shifting back by the padding, to land
   * in the same native-pixel coordinate space every point is stored in
   * (dragging is unaffected by this — Konva's node.x()/y() during a drag are
   * already reported in that same undistorted local space regardless of zoom).
   */
  const getLayerPoint = (stage: Konva.Stage): Point2D => {
    const pos = stage.getPointerPosition()
    if (!pos) return { x: 0, y: 0 }
    return { x: pos.x / zoom - STAGE_PADDING, y: pos.y / zoom - STAGE_PADDING }
  }

  const handleStageClick = (e: Konva.KonvaEventObject<MouseEvent>) => {
    const stage = e.target.getStage()
    if (!stage || !stage.getPointerPosition()) return
    const point = getLayerPoint(stage) // px in image space

    if (tool === 'calibrate') {
      if (calibrationLine.length === 0) {
        setCalibrationLine([point])
      } else if (calibrationLine.length === 1) {
        setCalibrationLine([calibrationLine[0], point])
      }
      return
    }

    if (tool === 'boundary' || tool === 'obstacle-polygon') {
      // Double-click closes the shape; single click adds a point.
      setInProgressPolygon((prev) => [...prev, point])
      return
    }
  }

  // Clicking the active tool again turns it off (back to plain view); an unfinished polygon is dropped.
  const toggleTool = (next: Tool) => {
    setInProgressPolygon([])
    setTool((current) => (current === next ? 'view' : next))
  }

  const handleStageDblClick = () => {
    if (tool === 'boundary' && inProgressPolygon.length >= 3) {
      setBoundaryDraft(pxPointsToCm(inProgressPolygon))
      setInProgressPolygon([])
      setTool('view')
    } else if (tool === 'obstacle-polygon' && inProgressPolygon.length >= 3) {
      setObstaclesDraft((prev) => [
        ...prev,
        { id: newObstacleId(), type: 'polygon', points: pxPointsToCm(inProgressPolygon) },
      ])
      setInProgressPolygon([])
      setTool('view')
    }
  }

  // Rect/circle obstacles: click-drag directly on the stage.
  const dragStartPx = useRef<Point2D | null>(null)
  const [dragPreview, setDragPreview] = useState<{ start: Point2D; current: Point2D } | null>(null)

  const handleStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (tool !== 'obstacle-rect' && tool !== 'obstacle-circle') return
    const stage = e.target.getStage()
    if (!stage || !stage.getPointerPosition()) return
    const point = getLayerPoint(stage)
    dragStartPx.current = point
    setDragPreview({ start: point, current: point })
  }

  const handleStageMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (!dragStartPx.current) return
    const stage = e.target.getStage()
    if (!stage || !stage.getPointerPosition()) return
    setDragPreview({ start: dragStartPx.current, current: getLayerPoint(stage) })
  }

  const handleStageMouseUp = () => {
    if (!dragStartPx.current || !dragPreview) {
      dragStartPx.current = null
      setDragPreview(null)
      return
    }
    const { start, current } = dragPreview
    if (!cmPerPx) {
      setError(t('fpCalibrateFirstObstacles'))
    } else if (tool === 'obstacle-rect') {
      const widthPx = Math.abs(current.x - start.x)
      const depthPx = Math.abs(current.y - start.y)
      if (widthPx > 4 && depthPx > 4) {
        const centerPx = { x: (start.x + current.x) / 2, y: (start.y + current.y) / 2 }
        setObstaclesDraft((prev) => [
          ...prev,
          {
            id: newObstacleId(),
            type: 'rect',
            center: pxToCm(centerPx),
            widthCm: widthPx * cmPerPx,
            depthCm: depthPx * cmPerPx,
            rotationDeg: 0,
          },
        ])
      }
    } else if (tool === 'obstacle-circle') {
      const radiusPx = distanceCm(start, current) // px distance, name is generic
      if (radiusPx > 4) {
        setObstaclesDraft((prev) => [
          ...prev,
          { id: newObstacleId(), type: 'circle', center: pxToCm(start), radiusCm: radiusPx * cmPerPx },
        ])
      }
    }
    dragStartPx.current = null
    setDragPreview(null)
  }

  function pxToCm(p: Point2D): Point2D {
    if (!cmPerPx) return p
    return { x: p.x * cmPerPx, y: p.y * cmPerPx }
  }
  function pxPointsToCm(points: Point2D[]): Point2D[] {
    return points.map(pxToCm)
  }
  function cmToPx(p: Point2D): Point2D {
    if (!cmPerPx) return p
    return { x: p.x / cmPerPx, y: p.y / cmPerPx }
  }

  // ─── Calibration confirm ─────────────────────────────────────────────────

  const confirmCalibration = async () => {
    const lengthCm = parseFloat(calibrationInputCm)
    if (calibrationLine.length !== 2 || !lengthCm || lengthCm <= 0) {
      setError(t('fpNeedReference'))
      return
    }
    const pxLength = distanceCm(calibrationLine[0], calibrationLine[1])
    const ratio = lengthCm / pxLength
    setSaving(true)
    try {
      await updateRoomCalibration(room.id, ratio)
      onRoomUpdated({ ...room, cm_per_px: ratio })
      setCalibrationLine([])
      setCalibrationInputCm('')
      setError(null)
      setTool('boundary')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('fpCalibrationFailed'))
    } finally {
      setSaving(false)
    }
  }

  // ─── Save boundary / obstacles ────────────────────────────────────────────

  const saveBoundary = async () => {
    setSaving(true)
    try {
      await updateRoomBoundary(room.id, boundaryDraft)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('fpBoundaryFailed'))
    } finally {
      setSaving(false)
    }
  }

  const saveObstacles = async () => {
    setSaving(true)
    try {
      await updateRoomObstacles(room.id, obstaclesDraft)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('fpObstaclesFailed'))
    } finally {
      setSaving(false)
    }
  }

  const removeObstacle = (id: string) => {
    setObstaclesDraft((prev) => prev.filter((o) => o.id !== id))
  }

  const boundaryPx = boundaryDraft.map(cmToPx)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png"
          onChange={handleFileSelected}
          className="hidden"
          id="floor-plan-upload"
        />
        <label
          htmlFor="floor-plan-upload"
          className="cursor-pointer rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700"
        >
          {uploading ? t('fpUploading') : room.floor_plan_image_url ? t('fpReplace') : t('fpUpload')}
        </label>

        {room.floor_plan_image_url && (
          <>
            <ToolButton active={tool === 'calibrate'} onClick={() => toggleTool('calibrate')} disabled={saving}>
              {t('fpCalibrate')}
            </ToolButton>
            <ToolButton
              active={tool === 'boundary'}
              onClick={() => toggleTool('boundary')}
              disabled={!cmPerPx || saving}
            >
              {t('fpTraceWalls')}
            </ToolButton>
            <ToolButton
              active={tool === 'obstacle-rect'}
              onClick={() => toggleTool('obstacle-rect')}
              disabled={!cmPerPx || saving}
            >
              {t('fpRectObstacle')}
            </ToolButton>
            <ToolButton
              active={tool === 'obstacle-circle'}
              onClick={() => toggleTool('obstacle-circle')}
              disabled={!cmPerPx || saving}
            >
              {t('fpCircleObstacle')}
            </ToolButton>
            <ToolButton
              active={tool === 'obstacle-polygon'}
              onClick={() => toggleTool('obstacle-polygon')}
              disabled={!cmPerPx || saving}
            >
              {t('fpFreeformObstacle')}
            </ToolButton>
          </>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {!cmPerPx && room.floor_plan_image_url && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{t('fpCalibrateFirst')}</p>
      )}

      {tool === 'calibrate' && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-sm">
          <span className="text-gray-700">{t('fpClickTwoPoints')}</span>
          <input
            type="number"
            placeholder={t('fpLengthCm')}
            value={calibrationInputCm}
            onChange={(e) => setCalibrationInputCm(e.target.value)}
            className="w-28 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-gray-900 focus:border-brand-400 focus:outline-none"
          />
          <button
            onClick={confirmCalibration}
            disabled={calibrationLine.length !== 2 || saving}
            className="rounded-full bg-brand-600 px-3 py-1 text-white hover:bg-brand-700 disabled:opacity-40"
          >
            {t('fpSetScale')}
          </button>
        </div>
      )}

      {(tool === 'boundary' || tool === 'obstacle-polygon') && (
        <p className="text-xs text-gray-500">
          {t('fpClickPoints', { count: inProgressPolygon.length })}
        </p>
      )}

      {room.floor_plan_image_url && image && (
        <>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Math.round((z - 0.1) * 100) / 100))}
              className="rounded-full border border-gray-200 bg-white px-3 py-0.5 text-sm text-gray-700 hover:bg-gray-50"
              aria-label={t('fpZoomOut')}
            >
              −
            </button>
            <span className="w-12 text-center text-sm text-gray-500">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Math.round((z + 0.1) * 100) / 100))}
              className="rounded-full border border-gray-200 bg-white px-3 py-0.5 text-sm text-gray-700 hover:bg-gray-50"
              aria-label={t('fpZoomIn')}
            >
              +
            </button>
            <button
              onClick={() => setZoom(fitZoom() ?? 1)}
              className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-600 hover:bg-gray-50"
            >
              {t('fpReset')}
            </button>
          </div>
          <div ref={setFrameEl} className="overflow-auto rounded-xl border border-gray-200" style={{ maxHeight: FRAME_MAX_HEIGHT }}>
            <div className="mx-auto w-fit">
            <Stage
              width={(imageWidthPx + STAGE_PADDING * 2) * zoom}
              height={(imageHeightPx + STAGE_PADDING * 2) * zoom}
              scaleX={zoom}
              scaleY={zoom}
              onClick={handleStageClick}
              onDblClick={handleStageDblClick}
              onMouseDown={handleStageMouseDown}
              onMouseMove={handleStageMouseMove}
              onMouseUp={handleStageMouseUp}
            >
              <Layer x={STAGE_PADDING} y={STAGE_PADDING}>
                <KonvaImage image={image} width={imageWidthPx} height={imageHeightPx} opacity={0.85} />

              {/* Saved wall boundary — vertices are draggable so a misplaced
                  point can be nudged without redrawing the whole shape. Hidden
                  while actively tracing a brand-new polygon so the handles
                  don't clash with in-progress points. */}
              {boundaryPx.length >= 3 && inProgressPolygon.length === 0 && (
                <>
                  <Line
                    points={boundaryPx.flatMap((p) => [p.x, p.y])}
                    closed
                    stroke="#dc2626"
                    strokeWidth={4}
                    fill="rgba(220,38,38,0.06)"
                  />
                  {boundaryPx.map((p, i) => (
                    <Circle
                      key={i}
                      x={p.x}
                      y={p.y}
                      radius={5}
                      fill="#dc2626"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                      draggable
                      onClick={(e) => { e.cancelBubble = true }}
                      onMouseDown={(e) => { e.cancelBubble = true }}
                      onDragMove={(e) => {
                        const { x, y } = e.target.position()
                        setBoundaryDraft((prev) => prev.map((pt, idx) => (idx === i ? pxToCm({ x, y }) : pt)))
                      }}
                    />
                  ))}
                </>
              )}

              {/* Saved obstacles — draggable as a whole shape (translate) so a
                  misplaced pillar/column can be repositioned without deleting
                  and redrawing it. */}
              {obstaclesDraft.map((o) => (
                <ObstacleShapeRender
                  key={o.id}
                  obstacle={o}
                  cmToPx={cmToPx}
                  pxToCm={pxToCm}
                  cmPerPx={cmPerPx ?? 1}
                  onDoubleClick={() => removeObstacle(o.id)}
                  onMoved={(updated) => setObstaclesDraft((prev) => prev.map((existing) => (existing.id === o.id ? updated : existing)))}
                />
              ))}

              {/* In-progress polygon (boundary or freeform obstacle) — points
                  are draggable so a misplaced click can be corrected before
                  double-clicking to close the shape. */}
              {inProgressPolygon.length > 0 && (
                <>
                  <Line
                    points={inProgressPolygon.flatMap((p) => [p.x, p.y])}
                    stroke={tool === 'boundary' ? '#dc2626' : '#d97706'}
                    strokeWidth={3}
                    dash={[6, 4]}
                  />
                  {inProgressPolygon.map((p, i) => (
                    <Circle
                      key={i}
                      x={p.x}
                      y={p.y}
                      radius={5}
                      fill={tool === 'boundary' ? '#dc2626' : '#d97706'}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                      draggable
                      onClick={(e) => { e.cancelBubble = true }}
                      onMouseDown={(e) => { e.cancelBubble = true }}
                      onDragMove={(e) => {
                        const { x, y } = e.target.position()
                        setInProgressPolygon((prev) => prev.map((pt, idx) => (idx === i ? { x, y } : pt)))
                      }}
                    />
                  ))}
                </>
              )}

              {/* Calibration line — endpoints are draggable, which matters
                  most here since a bad calibration throws off every cm
                  measurement derived from it afterward. */}
              {calibrationLine.length > 0 && (
                <>
                  <Line
                    points={calibrationLine.flatMap((p) => [p.x, p.y])}
                    stroke="#2563eb"
                    strokeWidth={3}
                  />
                  {calibrationLine.map((p, i) => (
                    <Circle
                      key={i}
                      x={p.x}
                      y={p.y}
                      radius={6}
                      fill="#2563eb"
                      stroke="#ffffff"
                      strokeWidth={1.5}
                      draggable
                      onClick={(e) => { e.cancelBubble = true }}
                      onMouseDown={(e) => { e.cancelBubble = true }}
                      onDragMove={(e) => {
                        const { x, y } = e.target.position()
                        setCalibrationLine((prev) => prev.map((pt, idx) => (idx === i ? { x, y } : pt)))
                      }}
                    />
                  ))}
                </>
              )}

              {/* Live drag preview for rect/circle obstacles */}
              {dragPreview &&
                (tool === 'obstacle-rect' ? (
                  <Rect
                    x={Math.min(dragPreview.start.x, dragPreview.current.x)}
                    y={Math.min(dragPreview.start.y, dragPreview.current.y)}
                    width={Math.abs(dragPreview.current.x - dragPreview.start.x)}
                    height={Math.abs(dragPreview.current.y - dragPreview.start.y)}
                    stroke="#d97706"
                    strokeWidth={2}
                    dash={[4, 3]}
                  />
                ) : (
                  <Circle
                    x={dragPreview.start.x}
                    y={dragPreview.start.y}
                    radius={distanceCm(dragPreview.start, dragPreview.current)}
                    stroke="#d97706"
                    strokeWidth={2}
                    dash={[4, 3]}
                  />
                ))}
            </Layer>
          </Stage>
            </div>
          </div>
        </>
      )}

      {room.floor_plan_image_url && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={saveBoundary}
            disabled={saving || boundaryDraft.length < 3}
            className="rounded-full bg-red-600 px-4 py-1.5 text-sm text-white hover:bg-red-700 disabled:opacity-40"
          >
            {t('fpSaveBoundary')}
          </button>
          <button
            onClick={saveObstacles}
            disabled={saving}
            className="rounded-full bg-amber-600 px-4 py-1.5 text-sm text-white hover:bg-amber-700 disabled:opacity-40"
          >
            {t('fpSaveObstacles', { count: obstaclesDraft.length })}
          </button>
          <span className="text-[11px] text-gray-400">{t('fpRemoveHint')}</span>
        </div>
      )}
    </div>
  )
}

function ToolButton({
  active,
  onClick,
  disabled,
  children,
}: {
  active: boolean
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-full border px-3 py-1 text-xs disabled:opacity-40 ${
        active ? 'border-brand-300 bg-brand-50 font-medium text-brand-800' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
      }`}
    >
      {children}
    </button>
  )
}

function ObstacleShapeRender({
  obstacle,
  cmToPx,
  pxToCm,
  cmPerPx,
  onDoubleClick,
  onMoved,
}: {
  obstacle: ObstacleShape
  cmToPx: (p: Point2D) => Point2D
  pxToCm: (p: Point2D) => Point2D
  cmPerPx: number
  onDoubleClick: () => void
  onMoved: (updated: ObstacleShape) => void
}) {
  // cmToPx only maps positions (pure scale from the origin); lengths (radius,
  // width, depth) convert directly via the same ratio, no point math needed.
  const pxPerCm = 1 / cmPerPx
  const shared = {
    fill: 'rgba(217,119,6,0.25)',
    stroke: '#d97706',
    strokeWidth: 2,
    onDblClick: onDoubleClick,
    onMouseDown: (e: Konva.KonvaEventObject<MouseEvent>) => { e.cancelBubble = true },
    draggable: true,
  }

  if (obstacle.type === 'circle') {
    const c = cmToPx(obstacle.center)
    return (
      <Circle
        x={c.x}
        y={c.y}
        radius={obstacle.radiusCm * pxPerCm}
        {...shared}
        onDragEnd={(e) => onMoved({ ...obstacle, center: pxToCm({ x: e.target.x(), y: e.target.y() }) })}
      />
    )
  }
  if (obstacle.type === 'rect') {
    const c = cmToPx(obstacle.center)
    const wPx = obstacle.widthCm * pxPerCm
    const dPx = obstacle.depthCm * pxPerCm
    return (
      <Group
        x={c.x}
        y={c.y}
        rotation={obstacle.rotationDeg}
        draggable
        onDragEnd={(e) => onMoved({ ...obstacle, center: pxToCm({ x: e.target.x(), y: e.target.y() }) })}
      >
        <Rect x={-wPx / 2} y={-dPx / 2} width={wPx} height={dPx} {...shared} draggable={false} />
      </Group>
    )
  }
  const pointsPx = obstacle.points.map(cmToPx)
  return (
    <Line
      points={pointsPx.flatMap((p) => [p.x, p.y])}
      closed
      {...shared}
      onDragEnd={(e) => {
        // Group-less freeform drag: Konva reports the Line's own x/y offset
        // (it starts at 0,0 since points are absolute), so that offset is the
        // px delta to apply to every point, then reset the node back to 0,0
        // since the points array itself now carries the new position.
        const deltaPx = { x: e.target.x(), y: e.target.y() }
        const deltaCm = { x: deltaPx.x * cmPerPx, y: deltaPx.y * cmPerPx }
        e.target.position({ x: 0, y: 0 })
        onMoved({
          ...obstacle,
          points: obstacle.points.map((p) => ({ x: p.x + deltaCm.x, y: p.y + deltaCm.y })),
        })
      }}
    />
  )
}
