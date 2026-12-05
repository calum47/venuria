import { create } from 'zustand'
import { LayoutObject } from '@/types'

type LayoutStore = {
  layoutObjects: LayoutObject[]
  selectedObjectId: string | null
  snapToGrid: boolean
  gridSizeCm: number
  projectId: string | null
  isSaving: boolean
  lastSaved: Date | null
  selectedObjectIds: string[]   // the multi-select set

  addObject: (object: LayoutObject) => void
  addObjects: (objects: LayoutObject[]) => void
  updateObject: (id: string, changes: Partial<LayoutObject>) => void
  removeObject: (id: string) => void
  removeObjectWithChairs: (id: string) => void
  selectObject: (id: string | null) => void
  toggleSnapToGrid: () => void
  setGridSize: (sizeCm: number) => void
  setProjectId: (id: string) => void
  setLayoutObjects: (objects: LayoutObject[]) => void
  setIsSaving: (saving: boolean) => void
  setLastSaved: (date: Date) => void
  rotateObjectWithChairs: (id: string, newRotationDeg: number) => void
  setSelectedObjectIds: (ids: string[]) => void
  addToSelection: (id: string) => void
  moveSelection: (deltaX: number, deltaY: number) => void
  /** Swaps a ceremony block's chairs for a new set (same ids where a seat stayed) and selects the block. */
  replaceBlock: (blockId: string, chairs: LayoutObject[]) => void
  /** Sets many positions in one update (a table and its chairs, a group drag). */
  setPositions: (positions: Map<string, { x: number; y: number }>) => void
  /** Turns objects together around the middle of the group (their chairs must be in `ids` too). */
  rotateObjects: (ids: string[], deltaDeg: number) => void
  deleteSelection: () => void

  // ── Undo / redo (per area: loading or switching area clears it) ──
  /** Earlier states of layoutObjects, newest last. A burst of changes (one drag, one rotate, one paste) is one step. */
  past: LayoutObject[][]
  future: LayoutObject[][]
  /** Replaces the objects and clears the history: for loading an area, not for an edit. */
  loadLayoutObjects: (objects: LayoutObject[]) => void
  undo: () => void
  redo: () => void
  /** While a drag or rotate is in progress, its many small updates stay one undo step. */
  holdHistory: (hold: boolean) => void
}

const HISTORY_LIMIT = 100
/** Changes closer together than this are one undo step. */
const BURST_MS = 400


/** After removing objects, syncs each surviving table's chairIds/chairCount with the chairs that remain (no ghost chairs). */
function syncChairBookkeeping(objects: LayoutObject[]): LayoutObject[] {
  const chairsByTable = new Map<string, string[]>()
  objects.forEach((o) => {
    if (!o.isChairFor) return
    const list = chairsByTable.get(o.isChairFor) ?? []
    list.push(o.id)
    chairsByTable.set(o.isChairFor, list)
  })
  return objects.map((o) => {
    if (!o.chairIds) return o
    const remaining = chairsByTable.get(o.id) ?? []
    if (remaining.length === o.chairIds.length && remaining.every((id) => o.chairIds!.includes(id))) return o
    return { ...o, chairIds: remaining, chairCount: remaining.length }
  })
}

// Burst bookkeeping for undo. The first change of a burst saves the state before it; the burst ends after BURST_MS of quiet
// (and never while a drag or rotate holds it open).
const history = {
  open: false,
  held: false,
  applying: false,
  timer: null as ReturnType<typeof setTimeout> | null,
  reset() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.open = false
  },
  closeSoon() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.timer = null
      if (this.held) return
      this.open = false
    }, BURST_MS)
  },
}

export const useLayoutStore = create<LayoutStore>((set) => ({
  layoutObjects: [],
  selectedObjectId: null,
  snapToGrid: true,
  gridSizeCm: 50,
  projectId: null,
  isSaving: false,
  lastSaved: null,

  addObject: (object) =>
    set((state) => ({
      layoutObjects: [...state.layoutObjects, object]
    })),

  addObjects: (objects) =>
    set((state) => ({
      layoutObjects: [...state.layoutObjects, ...objects]
    })),

  updateObject: (id, changes) =>
    set((state) => ({
      layoutObjects: state.layoutObjects.map((obj) =>
        obj.id === id ? { ...obj, ...changes } : obj
      )
    })),

  removeObject: (id) =>
    set((state) => ({
      layoutObjects: state.layoutObjects.filter((obj) => obj.id !== id),
      selectedObjectId:
        state.selectedObjectId === id ? null : state.selectedObjectId
    })),

  removeObjectWithChairs: (id) =>
    set((state) => ({
      layoutObjects: syncChairBookkeeping(
        state.layoutObjects.filter((obj) => obj.id !== id && obj.isChairFor !== id),
      ),
      selectedObjectId:
        state.selectedObjectId === id ? null : state.selectedObjectId,
      selectedObjectIds: state.selectedObjectIds.filter((i) => i !== id),
    })),

  // In the store implementation:
  selectedObjectIds: [],

  setSelectedObjectIds: (ids) => set({ selectedObjectIds: ids }),

  addToSelection: (id) =>
    set((state) => ({
      selectedObjectIds: state.selectedObjectIds.includes(id)
        ? state.selectedObjectIds.filter((i) => i !== id)
        : [...state.selectedObjectIds, id],
    })),

  moveSelection: (deltaX, deltaY) =>
    set((state) => ({
      layoutObjects: state.layoutObjects.map((obj) =>
        state.selectedObjectIds.includes(obj.id)
          ? { ...obj, positionCm: { x: obj.positionCm.x + deltaX, y: obj.positionCm.y + deltaY } }
          : obj
      ),
    })),

  setPositions: (positions) =>
    set((state) => ({
      layoutObjects: state.layoutObjects.map((obj) => {
        const p = positions.get(obj.id)
        return p ? { ...obj, positionCm: { x: p.x, y: p.y } } : obj
      }),
    })),

  replaceBlock: (blockId, chairs) =>
    set((state) => {
      const first = state.layoutObjects.findIndex((o) => o.ceremony?.blockId === blockId)
      const rest = state.layoutObjects.filter((o) => o.ceremony?.blockId !== blockId)
      const at = first === -1 ? rest.length : Math.min(first, rest.length)
      return {
        layoutObjects: [...rest.slice(0, at), ...chairs, ...rest.slice(at)],
        selectedObjectId: null,
        selectedObjectIds: chairs.map((c) => c.id),
      }
    }),

  rotateObjects: (ids, deltaDeg) =>
    set((state) => {
      const set = new Set(ids)
      const selected = state.layoutObjects.filter((o) => set.has(o.id))
      if (selected.length === 0) return state
      const xs = selected.map((o) => o.positionCm.x)
      const ys = selected.map((o) => o.positionCm.y)
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2
      const rad = (deltaDeg * Math.PI) / 180
      return {
        layoutObjects: state.layoutObjects.map((obj) => {
          if (!set.has(obj.id)) return obj
          const dx = obj.positionCm.x - cx
          const dy = obj.positionCm.y - cy
          return {
            ...obj,
            positionCm: { x: cx + dx * Math.cos(rad) - dy * Math.sin(rad), y: cy + dx * Math.sin(rad) + dy * Math.cos(rad) },
            rotationDeg: obj.rotationDeg + deltaDeg,
          }
        }),
      }
    }),

  deleteSelection: () =>
    set((state) => {
      // A plain click only sets selectedObjectId; marquee selection fills
      // selectedObjectIds. Delete whichever is active.
      const selected = state.selectedObjectIds.length > 0
        ? state.selectedObjectIds
        : state.selectedObjectId ? [state.selectedObjectId] : []
      if (selected.length === 0) return state

      // Also delete any chairs that belong to selected tables
      const idsToDelete = new Set(selected)
      state.layoutObjects.forEach((obj) => {
        if (obj.isChairFor && idsToDelete.has(obj.isChairFor)) {
          idsToDelete.add(obj.id)
        }
      })
      return {
        layoutObjects: syncChairBookkeeping(state.layoutObjects.filter((o) => !idsToDelete.has(o.id))),
        selectedObjectIds: [],
        selectedObjectId: null,
      }
    }),

  rotateObjectWithChairs: (id, newRotationDeg) =>
    set((state) => {
      const obj = state.layoutObjects.find((o) => o.id === id)
      if (!obj) return state

      const oldRotation = obj.rotationDeg
      const deltaRad = ((newRotationDeg - oldRotation) * Math.PI) / 180
      const tx = obj.positionCm.x
      const ty = obj.positionCm.y

      const updated = state.layoutObjects.map((o) => {
        if (o.id === id) return { ...o, rotationDeg: newRotationDeg }

        if (o.isChairFor === id) {
          const dx = o.positionCm.x - tx
          const dy = o.positionCm.y - ty
          const rotatedX = dx * Math.cos(deltaRad) - dy * Math.sin(deltaRad)
          const rotatedY = dx * Math.sin(deltaRad) + dy * Math.cos(deltaRad)
          return {
            ...o,
            positionCm: { x: tx + rotatedX, y: ty + rotatedY },
            rotationDeg: o.rotationDeg + (newRotationDeg - oldRotation),
          }
        }

        return o
      })

      return { layoutObjects: updated }
    }),

  selectObject: (id) => set({ selectedObjectId: id }),
  toggleSnapToGrid: () => set((state) => ({ snapToGrid: !state.snapToGrid })),
  setGridSize: (sizeCm) => set({ gridSizeCm: sizeCm }),
  setProjectId: (id) => set({ projectId: id }),
  setLayoutObjects: (objects) => set({ layoutObjects: objects }),

  past: [],
  future: [],
  loadLayoutObjects: (objects) => {
    history.reset()
    history.applying = true
    set({ layoutObjects: objects, past: [], future: [], selectedObjectId: null, selectedObjectIds: [] })
    history.applying = false
  },
  undo: () => {
    const { past, future, layoutObjects } = useLayoutStore.getState()
    if (past.length === 0) return
    history.reset()
    history.applying = true
    set({
      layoutObjects: past[past.length - 1],
      past: past.slice(0, -1),
      future: [...future, layoutObjects],
      selectedObjectId: null,
      selectedObjectIds: [],
    })
    history.applying = false
  },
  redo: () => {
    const { past, future, layoutObjects } = useLayoutStore.getState()
    if (future.length === 0) return
    history.reset()
    history.applying = true
    set({
      layoutObjects: future[future.length - 1],
      future: future.slice(0, -1),
      past: [...past, layoutObjects],
      selectedObjectId: null,
      selectedObjectIds: [],
    })
    history.applying = false
  },
  holdHistory: (hold) => {
    history.held = hold
    if (!hold) history.closeSoon()
  },
  setIsSaving: (saving) => set({ isSaving: saving }),
  setLastSaved: (date) => set({ lastSaved: date }),
}))

useLayoutStore.subscribe((state, prev) => {
  if (state.layoutObjects === prev.layoutObjects || history.applying) return
  if (!history.open) {
    history.open = true
    useLayoutStore.setState({
      past: [...state.past, prev.layoutObjects].slice(-HISTORY_LIMIT),
      future: [],
    })
  }
  history.closeSoon()
})
