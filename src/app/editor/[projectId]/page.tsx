'use client'

import CoupleChangesNotice from '@/components/couple/CoupleChangesNotice'
import { useState, useEffect, useCallback, useRef, useSyncExternalStore } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { INTL_TAG, type Locale } from '@/i18n/config'

import FloorPlanCanvas, { type CanvasApi } from '@/components/canvas/FloorPlanCanvas'
import CeremonyChairsModal, { type CeremonyLayout } from '@/components/canvas/CeremonyChairsModal'
import { supabase } from '@/lib/supabase/client'
import { loadExportBrandingForProject } from '@/lib/pdfExport/assets'
import CatalogSidebar from '@/components/canvas/CatalogSidebar'
import PropertiesPanel from '@/components/canvas/PropertiesPanel'
import ChairCountPopover from '@/components/canvas/ChairCountPopover'
import GuestPanel from '@/components/canvas/GuestPanel'
import ChairAssignmentPopover from '@/components/canvas/ChairAssignmentPopover'
import AutoArrangeModal from '@/components/canvas/AutoArrangeModal'
import TableSettingModal from '@/components/canvas/TableSettingModal'
import ProjectActivityModal from '@/components/changelog/ProjectActivityModal'
import ZonePanel from '@/components/zones/ZonePanel'
import ProjectSidebar from '@/components/project/ProjectSidebar'
import { useZoneStore } from '@/stores/zoneStore'

import { useLayoutStore } from '@/stores/layoutStore'
import { useGuestStore } from '@/stores/guestStore'
import { LayoutObject } from '@/types'
import { DbCatalogItem, DbRoom, DbTableSettingTemplate } from '@/types/db'
import { generateChairObjects, getTableChairConfig, calculateChairPositionsFromSides } from '@/lib/utils/seating'
import { buildBlockChairs, defaultBlock, seatSpots } from '@/lib/ceremonyBlock'
import CeremonyBlockPanel from '@/components/canvas/CeremonyBlockPanel'
import { generateId } from '@/lib/utils/coordinates'
import RoomCapacity from '@/components/canvas/RoomCapacity'
import AreaPicker from '@/components/canvas/AreaPicker'
import { defaultModeForUses, firstAssignedRoom, toUseMap, usesOfRoom, type AreaUseMap } from '@/lib/areaUses'
import { getAreaUses, projectHasFurniture, saveAreaUses } from '@/lib/supabase/areaUseQueries'
import { getLastPlan, saveLastPlan } from '@/lib/editorLastPlan'
import ToolIcon from '@/components/canvas/ToolbarIcons'
import {
  getCatalogItems,
  getProject,
  saveLayoutObjects,
  getLayoutObjects,
  getRoomsForVenue,
  getGuests,
  getSeatAssignments,
  assignSeat,
} from '@/lib/supabase/queries'
import { getTableSettingCatalogItems, listTemplates } from '@/lib/supabase/tableSettingQueries'

// ─── Editor page ──────────────────────────────────────────────────────────────

const toolBtn =
  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-gray-600 transition-colors hover:bg-gray-100 disabled:opacity-30'
const modeBtn = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors disabled:opacity-30'
/** Tool labels show only where the toolbar has room; below that the button is its icon (label in the tooltip). */
const wideLabel = 'hidden 2xl:inline'
const modeLabel = 'hidden xl:inline'

const noopSubscribe = () => () => {}

function Divider() {
  return <span aria-hidden className="h-5 w-px flex-shrink-0 bg-gray-200" />
}

export default function EditorPage() {
  const te = useTranslations('Editor')
  const ta = useTranslations('AreaPicker')
  const locale = useLocale() as Locale
  const params = useParams()
  const router = useRouter()
  const projectId = params.projectId as string

  // ── Store slices ────────────────────────────────────────────────────────────

  const {
    selectedObjectId,
    selectedObjectIds,
    layoutObjects,
    isSaving,
    lastSaved,
    past,
    future,
    undo,
    redo,
    setProjectId,
    loadLayoutObjects,
    setIsSaving,
    setLastSaved,
  } = useLayoutStore()

  const {
    isGuestMode,
    setGuestMode,
    guests,
    setGuests,
    setSeatAssignments,
    assignGuest,
  } = useGuestStore()
  const {
    zones,
    zoneMode,
    zoneTool,
    selectedZoneId,
    pendingPreset,
    loadZones,
    setZoneMode,
    selectZone,
    createZone,
    updateZoneLocal,
    persistZone,
    deleteZone,
  } = useZoneStore()

  // ── Local state ─────────────────────────────────────────────────────────────

  const [catalogItems, setCatalogItems] = useState<DbCatalogItem[]>([])
  const [rooms, setRooms] = useState<DbRoom[]>([])
  const [currentRoomId, setCurrentRoomId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const [isSwitchingRoom, setIsSwitchingRoom] = useState(false)
  // True for a Member opening a Public project they are not assigned to (migration 038): look, don't touch.
  const [viewOnly, setViewOnly] = useState(false)
  const viewOnlyRef = useRef(false)
  // A vendor the planner added to this project: sees the map read-only, without guests, summary or planner menus.
  const [vendorMode, setVendorMode] = useState(false)
  const [showAutoArrange, setShowAutoArrange] = useState(false)
  // Table settings (plates, glasses, candles…): scoped catalog items + team-wide templates
  const [settingItems, setSettingItems] = useState<DbCatalogItem[]>([])
  const [templates, setTemplates] = useState<DbTableSettingTemplate[]>([])
  const [showTemplates, setShowTemplates] = useState(false)
  // What each area is used for here (migration 096). null = not available (table missing or not readable).
  const [areaUses, setAreaUses] = useState<AreaUseMap | null>(null)
  // 'first' = first visit of an editing planner (no Cancel); 'edit' = reopened from the toolbar.
  const [areaPicker, setAreaPicker] = useState<'first' | 'edit' | null>(null)
  // The last area is remembered only once the start area has been applied.
  const [restored, setRestored] = useState(false)

  // Table dropped — waiting for the user to choose chair count
  const [pendingTableDrop, setPendingTableDrop] = useState<{
    tableObject: LayoutObject
    tableItem: DbCatalogItem
    maxChairs: number
  } | null>(null)

  // Chair clicked in seating plan mode — triggers assignment popover
  const [assigningChairId, setAssigningChairId] = useState<string | null>(null)
  // Where that chair is on screen, so the popover opens beside it instead of in the middle
  const [assigningAnchor, setAssigningAnchor] = useState<{ left: number; top: number; width: number; height: number } | null>(null)

  // ── Refs (keep stable values accessible inside async callbacks) ─────────────

  const exportJpgRef = useRef<(() => Promise<void>) | null>(null)
  const canvasApiRef = useRef<CanvasApi | null>(null)
  const [showCeremony, setShowCeremony] = useState(false)
  // ⌘ on a Mac, Ctrl elsewhere: for the shortcut hints. Known only in the browser.
  const modKey = useSyncExternalStore(
    noopSubscribe,
    () => (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘' : 'Ctrl'),
    () => 'Ctrl',
  )
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const currentRoomIdRef = useRef<string | null>(null)
  const layoutObjectsRef = useRef<LayoutObject[]>([])
  const isSwitchingRoomRef = useRef(false)

  // Keep refs in sync with state
  useEffect(() => { currentRoomIdRef.current = currentRoomId }, [currentRoomId])
  useEffect(() => { layoutObjectsRef.current = layoutObjects }, [layoutObjects])
  useEffect(() => { isSwitchingRoomRef.current = isSwitchingRoom }, [isSwitchingRoom])

  // ── Initialise project ──────────────────────────────────────────────────────

  useEffect(() => {
    if (!projectId) return

    async function init() {
      try {
        const project = await getProject(projectId)
        if (!project) { router.push('/'); return }

        setProjectId(projectId)

        // Only an explicit 'view' switches editing off; any other answer leaves the editor as it was.
        const { data: access } = await supabase.rpc('planner_project_access', { pid: projectId })
        if (access === 'view') { viewOnlyRef.current = true; setViewOnly(true) }
        else if (access !== 'edit') {
          const { data: asVendor } = await supabase.rpc('vendor_can_view_project', { pid: projectId })
          if (asVendor === true) { viewOnlyRef.current = true; setViewOnly(true); setVendorMode(true) }
        }

        const [items, venueRooms, guestList, assignments] = await Promise.all([
          getCatalogItems(project.venue_id),
          getRoomsForVenue(project.venue_id),
          getGuests(projectId),
          getSeatAssignments(projectId),
        ])

        setCatalogItems(items)
        // Non-critical: a failure here must not stop the editor from opening
        Promise.all([getTableSettingCatalogItems(), listTemplates()])
          .then(([scoped, tpls]) => { setSettingItems(scoped); setTemplates(tpls) })
          .catch((err) => console.error('Failed to load table settings:', err))
        setRooms(venueRooms)
        setGuests(guestList)
        // getSeatAssignments already returns the correct shape including roomId — no remapping needed
        setSeatAssignments(assignments)

        // Area uses and the last plan are extras: a failure leaves the editor working as before.
        const [useRows, lastPlan] = await Promise.all([
          getAreaUses(projectId).catch((err) => { console.error('Failed to load area uses:', err); return null }),
          getLastPlan(projectId).catch(() => null),
        ])
        const useMap = useRows ? toUseMap(useRows) : null
        setAreaUses(useMap)

        // First visit of a planner who can edit: pick the areas, unless work has already started here.
        const canEdit = !viewOnlyRef.current
        if (canEdit && useRows && useRows.length === 0 && venueRooms.length > 0) {
          const started = await projectHasFurniture(projectId).catch(() => true)
          if (!started) setAreaPicker('first')
        }

        // Start room: ?room=ID (links per area) › the last plan › the first use with an area › the first area.
        const roomExists = (id: string | null | undefined) => (id ? venueRooms.find((r) => r.id === id) : undefined)
        const wantedRoom = new URLSearchParams(window.location.search).get('room')
        const firstRoom =
          roomExists(wantedRoom)
          ?? roomExists(lastPlan?.room)
          ?? roomExists(useMap ? firstAssignedRoom(useMap) : null)
          ?? venueRooms[0]
        if (firstRoom) {
          setCurrentRoomId(firstRoom.id)
          currentRoomIdRef.current = firstRoom.id
          const objects = await getLayoutObjects(projectId, firstRoom.id)
          loadLayoutObjects(objects)
        }
        setRestored(true)
      } catch (err) {
        console.error('Failed to initialise editor:', err)
        router.push('/')
      } finally {
        setIsLoading(false)
      }
    }

    init()
  }, [projectId, router, setProjectId, loadLayoutObjects, setGuests, setSeatAssignments])

  // ── Last area: remember it so the next visit opens there ────────────────────

  useEffect(() => {
    if (!restored || !projectId || !currentRoomId || vendorMode) return
    const timer = setTimeout(() => {
      saveLastPlan(projectId, currentRoomId).catch((err) => console.error('Failed to remember the last area:', err))
    }, 1500)
    return () => clearTimeout(timer)
  }, [restored, projectId, currentRoomId, vendorMode])


  // ── Zones (Phase 4b) — per room, reloaded on every room switch ─────────────

  useEffect(() => {
    if (!projectId || !currentRoomId) return
    loadZones(projectId, currentRoomId).catch((err) => console.error('Failed to load zones:', err))
  }, [projectId, currentRoomId, loadZones])

  const toggleZoneMode = () => {
    const next = !zoneMode
    if (next) {
      // Modes are exclusive; clear furniture selection so the Transformer hides.
      setGuestMode(false)
      useLayoutStore.getState().selectObject(null)
      useLayoutStore.getState().setSelectedObjectIds([])
    }
    setZoneMode(next)
  }

  // ── Auto-save ───────────────────────────────────────────────────────────────

  const triggerSave = useCallback(() => {
    if (!projectId || isSwitchingRoomRef.current || viewOnlyRef.current) return
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)

    saveTimerRef.current = setTimeout(async () => {
      if (isSwitchingRoomRef.current) return
      const roomId = currentRoomIdRef.current
      if (!roomId) return

      setIsSaving(true)
      try {
        await saveLayoutObjects(projectId, roomId, layoutObjectsRef.current)
        setLastSaved(new Date())
      } catch (err) {
        console.error('Auto-save failed:', err)
      } finally {
        setIsSaving(false)
      }
    }, 2000)
  }, [projectId, setIsSaving, setLastSaved])

  useEffect(() => {
    if (!projectId || isLoading) return
    triggerSave()
  }, [layoutObjects, projectId, isLoading, triggerSave])

  // ── Room switching ──────────────────────────────────────────────────────────

  const handleRoomSwitch = async (roomId: string) => {
    if (roomId === currentRoomId || isSwitchingRoom) return

    if (saveTimerRef.current) { clearTimeout(saveTimerRef.current); saveTimerRef.current = null }

    setIsSwitchingRoom(true)
    isSwitchingRoomRef.current = true

    if (currentRoomId && projectId && !viewOnlyRef.current) {
      try {
        await saveLayoutObjects(projectId, currentRoomId, layoutObjectsRef.current)
      } catch (err) {
        console.error('Failed to save before room switch:', err)
      }
    }

    try {
      const objects = await getLayoutObjects(projectId, roomId)
      loadLayoutObjects(objects)
      setCurrentRoomId(roomId)
      currentRoomIdRef.current = roomId
    } catch (err) {
      console.error('Failed to load room:', err)
    } finally {
      setIsSwitchingRoom(false)
      isSwitchingRoomRef.current = false
    }
  }

  const handleAreaUsesSave = async (map: AreaUseMap) => {
    await saveAreaUses(projectId, map)
    const wasFirst = areaPicker === 'first'
    setAreaUses(map)
    setAreaPicker(null)
    // After the first answer, open the first use that has an area.
    const target = firstAssignedRoom(map)
    if (wasFirst && target && target !== currentRoomIdRef.current) await handleRoomSwitch(target)
  }

  // ── Table drop & chair count ────────────────────────────────────────────────

  const handleTableDropped = (tableObject: LayoutObject, tableItem: DbCatalogItem) => {
    const { acceptsChairs, maxChairs } = getTableChairConfig(tableItem.name)

    if (!acceptsChairs) {
      useLayoutStore.getState().addObject(tableObject)
      return
    }

    // A Sweetheart Table always seats the couple: two chairs, no question.
    if (tableItem.name === 'Sweetheart Table') {
      addTableWithChairs(tableObject, tableItem, 2)
      return
    }

    setPendingTableDrop({ tableObject, tableItem, maxChairs })
  }

  const handleChairCountConfirm = (chairCount: number) => {
    if (!pendingTableDrop) return
    addTableWithChairs(pendingTableDrop.tableObject, pendingTableDrop.tableItem, chairCount)
    setPendingTableDrop(null)
  }

  const addTableWithChairs = (tableObject: LayoutObject, tableItem: DbCatalogItem, chairCount: number) => {
    const chairItem = catalogItems.find((i) => i.category === 'chairs')
      ?? catalogItems.find((i) => i.name.toLowerCase().includes('chair'))

    const isRound = tableItem.name.toLowerCase().includes('round')
        // A Sweetheart Table seats the couple side by side facing the room, so both chairs go on one edge (via chairSides)
        // instead of the default top+bottom split. Still editable afterwards with the Top/Bottom/Left/Right toggles.
    const isSweetheart = tableItem.name === 'Sweetheart Table'

    useLayoutStore.getState().addObject(tableObject)

    if (chairItem) {
      if (isSweetheart) {
        const sides = { top: true, bottom: false, left: false, right: false }
        const positions = calculateChairPositionsFromSides(
          tableObject.positionCm.x,
          tableObject.positionCm.y,
          tableItem.width_cm,
          tableItem.depth_cm,
          chairCount,
          chairItem.depth_cm,
          sides,
        )
        const chairs: LayoutObject[] = positions.map((pos) => ({
          id: generateId(),
          catalogItemId: chairItem.id,
          positionCm: { x: pos.x, y: pos.y },
          rotationDeg: pos.rotationDeg,
          quantity: 1,
          isChairFor: tableObject.id,
          chairEdge: 'top',
        }))
        useLayoutStore.getState().updateObject(tableObject.id, {
          chairCount,
          chairCatalogItemId: chairItem.id,
          chairIds: chairs.map((c) => c.id),
          chairSides: sides,
        })
        useLayoutStore.getState().addObjects(chairs)
      } else {
        const chairs = generateChairObjects(
          tableObject,
          tableItem.width_cm,
          tableItem.depth_cm,
          isRound,
          chairCount,
          chairItem.id,
          chairItem.width_cm,
          chairItem.depth_cm,
        )
        useLayoutStore.getState().updateObject(tableObject.id, {
          chairCount,
          chairCatalogItemId: chairItem.id,
          chairIds: chairs.map((c) => c.id),
        })
        useLayoutStore.getState().addObjects(chairs)
      }
    }
  }

  const handleChairSkip = () => {
    if (!pendingTableDrop) return
    useLayoutStore.getState().addObject(pendingTableDrop.tableObject)
    setPendingTableDrop(null)
  }

  // ── Ceremony chairs ─────────────────────────────────────────────────────────

  const placeCeremonyChairs = (layout: CeremonyLayout): boolean => {
    const api = canvasApiRef.current
    const chair = catalogItems.find((i) => i.id === layout.chairItemId)
    if (!api || !chair) return false
    // One editable block: rows around a front marker, centred on the view (then moved to free floor if needed).
    const cfg = defaultBlock(layout.rows, layout.perRow, layout.aisle, layout.shape === 'semicircle')
    const spots = seatSpots(cfg, chair.width_cm, chair.depth_cm)
    const xs = spots.map((p) => p.x)
    const ys = [0, ...spots.map((p) => p.y)]
    const c = api.viewCenterCm()
    const pose = { x: c.x - (Math.min(...xs) + Math.max(...xs)) / 2, y: c.y - (Math.min(...ys) + Math.max(...ys)) / 2, rotationDeg: 0 }
    const objects = buildBlockChairs({
      blockId: generateId(), cfg, pose, chairItemId: chair.id, chairWidthCm: chair.width_cm, chairDepthCm: chair.depth_cm,
    })
    if (!api.placeGroup(objects)) return false
    setShowCeremony(false)
    return true
  }

  // ── Guest seat assignment ───────────────────────────────────────────────────

  // Called when a guest is dragged from the panel and dropped onto a chair
  const handleGuestDropOnChair = useCallback(async (chairId: string, guestId: string) => {
    const roomId = currentRoomIdRef.current
    if (!roomId) return
    try {
      const assignment = await assignSeat(projectId, guestId, chairId, roomId)
      assignGuest({
        id: assignment.id,
        projectId,
        roomId,
        guestId,
        layoutObjectId: chairId,
      })
    } catch (err) {
      console.error('Failed to assign guest to chair:', err)
    }
  }, [projectId, assignGuest])

  // ── Derived values ──────────────────────────────────────────────────────────

  const currentRoom = rooms.find((r) => r.id === currentRoomId) ?? null
  // Ceremony chair rows are only offered in the area used for the Ceremony.
  const isCeremonyArea = !!currentRoom && !!areaUses && usesOfRoom(areaUses, currentRoom.id).includes('ceremony')

  const liveObject = selectedObjectId
    ? layoutObjects.find((o) => o.id === selectedObjectId) ?? null
    : null

  // The selection is exactly one ceremony block: its chairs, for the block panel.
  const selectedBlockChairs = (() => {
    if (selectedObjectIds.length === 0) return null
    const first = layoutObjects.find((o) => o.id === selectedObjectIds[0])
    const blockId = first?.ceremony?.blockId
    if (!blockId) return null
    const chairs = layoutObjects.filter((o) => o.ceremony?.blockId === blockId)
    return chairs.length === selectedObjectIds.length && chairs.every((c) => selectedObjectIds.includes(c.id)) ? chairs : null
  })()

  const assigningChair = assigningChairId
    ? layoutObjects.find((o) => o.id === assigningChairId)
    : null

  const assigningChairLabel = assigningChair?.tableLabel
    ?? String(
      layoutObjects
        .filter((o) => o.isChairFor === assigningChair?.isChairFor)
        .findIndex((o) => o.id === assigningChairId) + 1
    )

  // ── Render ──────────────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-400">{te('loadingProject')}</p>
      </div>
    )
  }

  return (
    <main className="flex h-screen w-screen overflow-hidden bg-gray-100">
      {/* The couple's seat changes since this planner last looked (migration 080). */}
      {!viewOnly && <CoupleChangesNotice projectId={projectId} area="seating" floating />}

      {/* Project sections, the same as on every project page, so Guests or Timetable is one click away (a vendor gets its own, shorter list). */}
      <ProjectSidebar projectId={projectId} viewOnly={viewOnly} side={vendorMode ? 'vendor' : 'planner'} rail />

      {/* Left sidebar — item catalog (hidden in guest and zone modes) */}
      {!viewOnly && !isGuestMode && !zoneMode && (
        <div className="flex-shrink-0">
          <CatalogSidebar catalogItems={catalogItems} onPick={(item) => canvasApiRef.current?.addAtCenter(item)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">

        {/* Toolbar: areas + capacity | tools (right). Moving between sections is the rail on the left. */}
        <div className="flex-shrink-0 h-12 bg-white border-b border-gray-200 flex items-center px-3 gap-2 lg:px-4 lg:gap-3 whitespace-nowrap">
          {viewOnly && (
            <span className="shrink-0 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800" title={te('viewOnlyHint')}>{te('viewOnly')}</span>
          )}
          {viewOnly && <Divider />}
          {/* Room tabs: scroll sideways when there are more areas than room */}
          <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-lg bg-gray-100 p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {rooms.map((room) => (
              <button
                key={room.id}
                onClick={() => handleRoomSwitch(room.id)}
                disabled={isSwitchingRoom}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1 rounded-md text-xs font-medium transition-colors disabled:opacity-50 ${
                  room.id === currentRoomId
                    ? 'bg-brand-600 text-white'
                    : 'text-gray-600 hover:bg-white'
                }`}
              >
                <ToolIcon name={room.type === 'outdoor' ? 'outdoor' : 'indoor'} />
                {areaUses && usesOfRoom(areaUses, room.id).length > 0 && (
                  <span className={room.id === currentRoomId ? 'text-white/80' : 'text-gray-400'}>
                    {usesOfRoom(areaUses, room.id).map((u) => ta(u)).join(' · ')} ·
                  </span>
                )}
                {room.name}
              </button>
            ))}
          </div>
          {!viewOnly && areaUses && rooms.length > 0 && (
            <button type="button" onClick={() => setAreaPicker('edit')} className={toolBtn} title={ta('editTitle')}>
              {ta('editButton')}
            </button>
          )}

          {/* Area capacity: seated / standing choice, load vs the venue's limit, over-the-limit warning */}
          <fieldset disabled={viewOnly} className="m-0 shrink-0 border-0 p-0">
          <RoomCapacity
            projectId={projectId}
            room={currentRoom}
            defaultMode={currentRoom && areaUses ? defaultModeForUses(usesOfRoom(areaUses, currentRoom.id)) : undefined}
            chairsInRoom={layoutObjects.filter((o) => o.isChairFor || catalogItems.find((c) => c.id === o.catalogItemId)?.category === 'chairs').length}
            guestTotal={guests.filter((g) => g.rsvp_status !== 'declined').length}
          />
          </fieldset>

          {/* Tools */}
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {!viewOnly && (<>
              <button
                onClick={undo}
                disabled={past.length === 0 || isGuestMode || zoneMode}
                className={toolBtn}
                title={te('undoHint', { mod: modKey })}
                aria-label={te('undo')}
              >
                <ToolIcon name="undo" />
              </button>
              <button
                onClick={redo}
                disabled={future.length === 0 || isGuestMode || zoneMode}
                className={toolBtn}
                title={te('redoHint', { mod: modKey })}
                aria-label={te('redo')}
              >
                <ToolIcon name="redo" />
              </button>
              {isCeremonyArea && (<>
              <Divider />
              <button
                onClick={() => setShowCeremony(true)}
                disabled={!currentRoom || isGuestMode || zoneMode || !catalogItems.some((i) => i.category === 'chairs')}
                className={toolBtn}
                title={te('ceremonyChairs')}
                aria-label={te('ceremonyChairs')}
              >
                <ToolIcon name="ceremony" /><span className={wideLabel}>{te('ceremonyChairs')}</span>
              </button>
              </>)}
            </>)}
            {!viewOnly && (
              <button
                onClick={() => setShowAutoArrange(true)}
                disabled={!currentRoom || isGuestMode}
                className={toolBtn}
                title={te('autoArrange')}
                aria-label={te('autoArrange')}
              >
                <ToolIcon name="arrange" /><span className={wideLabel}>{te('autoArrange')}</span>
              </button>
            )}
            <button
              onClick={() => exportJpgRef.current?.().catch((err) => console.error('JPG export failed:', err))}
              disabled={!currentRoom}
              title={te('exportJpgHint')}
              aria-label={te('exportJpg')}
              className={toolBtn}
            >
              <ToolIcon name="export" /><span className={wideLabel}>{te('exportJpg')}</span>
            </button>

            {!viewOnly && (<>
            <Divider />
            {/* Seating plan toggle (seat guests at tables) */}
            <button
              onClick={() => { if (!isGuestMode) setZoneMode(false); setGuestMode(!isGuestMode) }}
              title={te('seatingPlan')}
              aria-label={te('seatingPlan')}
              className={`${modeBtn} ${
                isGuestMode
                  ? 'bg-amber-500 text-white hover:bg-amber-600'
                  : 'text-gray-600 hover:bg-gray-100 border border-gray-200'
              }`}
            >
              <ToolIcon name="seating" /><span className={modeLabel}>{te('seatingPlan')}</span>
            </button>

            {/* Zone mode toggle */}
            <button
              onClick={toggleZoneMode}
              disabled={!currentRoom}
              title={zoneMode ? te('zonesOn') : te('zones')}
              aria-label={zoneMode ? te('zonesOn') : te('zones')}
              className={`${modeBtn} ${
                zoneMode
                  ? 'bg-indigo-500 text-white hover:bg-indigo-600'
                  : 'text-gray-600 hover:bg-gray-100 border border-gray-200'
              }`}
            >
              <ToolIcon name="zones" /><span className={modeLabel}>{zoneMode ? te('zonesOn') : te('zones')}</span>
            </button>
            </>)}
          </div>

          {/* Pan/zoom hint (the zoom level itself is shown by the control on the canvas) */}
          {zoom === 1 && <span className="hidden 3xl:inline text-xs text-gray-400">{te('zoomHint', { mod: modKey })}</span>}

          {/* Save status */}
          <div className="shrink-0 text-xs text-gray-400">
            {isSwitchingRoom && te('switchingRoom')}
            {!isSwitchingRoom && isSaving && te('saving')}
            {!isSwitchingRoom && !isSaving && lastSaved && te('saved', { time: lastSaved.toLocaleTimeString(INTL_TAG[locale]) })}
          </div>
        </div>

        {/* Canvas + side panels */}
        <div className="flex-1 flex min-w-0 min-h-0">
          <div className="flex-1 overflow-hidden min-w-0">
            <FloorPlanCanvas
              apiRef={canvasApiRef}
              exportRef={exportJpgRef}
              getExportBranding={() => loadExportBrandingForProject(supabase, projectId)}
              catalogItems={catalogItems}
              settingItems={settingItems}
              currentRoom={currentRoom}
              onZoomChange={setZoom}
              onTableDropped={handleTableDropped}
              isGuestMode={isGuestMode}
              onChairClickInGuestMode={(id, anchor) => { setAssigningAnchor(anchor ?? null); setAssigningChairId(id) }}
              onGuestDropOnChair={handleGuestDropOnChair}
              viewOnly={viewOnly}
              zones={zones}
              zoneMode={zoneMode}
              zoneTool={zoneTool}
              selectedZoneId={selectedZoneId}
              zoneDraftColor={pendingPreset.color}
              onZoneSelect={selectZone}
              onZoneCreate={(shape) => {
                if (!currentRoomId) return
                createZone(projectId, currentRoomId, shape).catch((err) => console.error('Failed to create zone:', err))
              }}
              onZoneChangeLocal={(id, shape) => updateZoneLocal(id, { shape })}
              onZoneCommit={(id) => persistZone(id).catch((err) => console.error('Failed to save zone:', err))}
              onZoneDelete={(id) => deleteZone(id).catch((err) => console.error('Failed to delete zone:', err))}
            />
          </div>

          {/* Properties panel — only when an object is selected outside seating plan mode */}
          {/* A ceremony block (all its chairs selected): rows, seats and curves */}
          {!viewOnly && !isGuestMode && !zoneMode && !liveObject && selectedBlockChairs && (
            <div className="flex-shrink-0">
              <CeremonyBlockPanel chairs={selectedBlockChairs} catalogItems={catalogItems} />
            </div>
          )}

          {!viewOnly && !isGuestMode && !zoneMode && liveObject && (
            <div className="flex-shrink-0">
              <PropertiesPanel
                object={liveObject}
                catalogItems={catalogItems}
                settingItems={settingItems}
                templates={templates}
                onManageTemplates={() => setShowTemplates(true)}
              />
            </div>
          )}

          {/* Zone panel — only in zone mode */}
          {zoneMode && (
            <div className="flex-shrink-0">
              <ZonePanel roomName={currentRoom?.name ?? ''} />
            </div>
          )}

          {/* Guest panel — only in seating plan mode */}
          {isGuestMode && (
            <GuestPanel projectId={projectId} />
          )}
        </div>
      </div>

      {/* Chair count popover — shown after a table is dropped */}
      {pendingTableDrop && (
        <ChairCountPopover
          tableId={pendingTableDrop.tableObject.id}
          tableName={pendingTableDrop.tableItem.name}
          maxChairs={pendingTableDrop.maxChairs}
          onConfirm={handleChairCountConfirm}
          onSkip={handleChairSkip}
        />
      )}

      {/* What other users changed since this user last opened the project.
          Mounted only after load so it never blocks the editor; renders
          nothing when there's nothing to show. */}
      {!isLoading && <ProjectActivityModal projectId={projectId} rooms={rooms} />}

      {areaPicker && areaUses && (
        <AreaPicker
          rooms={rooms}
          initial={areaUses}
          firstVisit={areaPicker === 'first'}
          onSave={handleAreaUsesSave}
          onClose={() => setAreaPicker(null)}
        />
      )}

      {/* Table setting templates */}
      {showTemplates && (
        <TableSettingModal
          items={settingItems}
          templates={templates}
          onClose={() => setShowTemplates(false)}
          onChanged={async () => setTemplates(await listTemplates())}
        />
      )}

      {/* Ceremony chairs: rows, straight or in a semicircle */}
      {showCeremony && isCeremonyArea && (
        <CeremonyChairsModal
          chairItems={catalogItems.filter((i) => i.category === 'chairs')}
          onClose={() => setShowCeremony(false)}
          onPlace={placeCeremonyChairs}
        />
      )}

      {/* Auto-Arrange modal */}
      {showAutoArrange && currentRoom && (
        <AutoArrangeModal
          catalogItems={catalogItems}
          currentRoom={currentRoom}
          existingObjects={layoutObjects}
          zones={zones}
          guestCount={guests.filter((g) => g.rsvp_status !== 'declined').length}
          onClose={() => setShowAutoArrange(false)}
          onArranged={(objects) => {
            useLayoutStore.getState().addObjects(objects)
            setShowAutoArrange(false)
          }}
        />
      )}

      {/* Chair assignment popover — shown when a chair is clicked in seating plan mode */}
      {assigningChairId && (
        <ChairAssignmentPopover
          chairId={assigningChairId}
          projectId={projectId}
          roomId={currentRoomId ?? ''}
          chairLabel={assigningChairLabel}
          anchor={assigningAnchor}
          onClose={() => setAssigningChairId(null)}
        />
      )}
    </main>
  )
}