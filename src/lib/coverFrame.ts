// How the RSVP cover photo is framed: zoom, rotation and a pan position.
// Pure maths, shared by the public page and the planner's editor so both show the same picture.

export type CoverView = { zoom: number; x: number; y: number; rotation: number }

export const DEFAULT_COVER_VIEW: CoverView = { zoom: 1, x: 50, y: 50, rotation: 0 }
export const COVER_ZOOM_MAX = 3

export const isDefaultView = (v: CoverView) => v.zoom === 1 && v.x === 50 && v.y === 50 && v.rotation === 0

export const viewOf = (c: { cover_zoom?: number | null; cover_x?: number | null; cover_y?: number | null; cover_rotation?: number | null } | null): CoverView => ({
  zoom: c?.cover_zoom ?? 1,
  x: c?.cover_x ?? 50,
  y: c?.cover_y ?? 50,
  rotation: c?.cover_rotation ?? 0,
})

type CoverCols = { cover_m_zoom?: number | null; cover_m_x?: number | null; cover_m_y?: number | null; cover_m_rotation?: number | null }

/** The separate phone framing, or null when phones use the computer one. */
export const mobileViewOf = (c: CoverCols | null): CoverView | null =>
  c && c.cover_m_zoom != null && c.cover_m_x != null && c.cover_m_y != null && c.cover_m_rotation != null
    ? { zoom: c.cover_m_zoom, x: c.cover_m_x, y: c.cover_m_y, rotation: c.cover_m_rotation }
    : null

export const sameMobile = (a: CoverView | null, b: CoverView | null) => (a === null || b === null ? a === b : sameView(a, b))

/** Phone width: matches Tailwind's `sm` breakpoint, where the hero's height changes too. */
export const PHONE_MAX_WIDTH = 639

export const sameView = (a: CoverView, b: CoverView) => a.zoom === b.zoom && a.x === b.x && a.y === b.y && a.rotation === b.rotation

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Rotation kept in -180..180 and to one decimal. */
export const normRotation = (deg: number) => {
  let d = ((deg + 180) % 360 + 360) % 360 - 180
  if (d === -180) d = 180
  return Math.round(d * 10) / 10
}

export type CoverLayout = {
  /** Size of the image as drawn (px), before rotation. */
  w: number
  h: number
  /** Where the frame centre sits in the image's own (rotated) axes, px. */
  tx: number
  ty: number
  /** Largest allowed |tx|, |ty| (the image must keep covering the frame). */
  maxX: number
  maxY: number
}

/**
 * Frame W×H, image iw×ih. The image is scaled so that, at zoom 1 and whatever the rotation, it still
 * covers the frame (no empty corners); zoom multiplies that. x/y (0..100) then pan within what is left over.
 */
export function coverLayout(W: number, H: number, iw: number, ih: number, v: CoverView): CoverLayout {
  const r = (v.rotation * Math.PI) / 180
  const c = Math.abs(Math.cos(r))
  const s = Math.abs(Math.sin(r))
  const hx = (W / 2) * c + (H / 2) * s
  const hy = (W / 2) * s + (H / 2) * c
  const base = Math.max((2 * hx) / iw, (2 * hy) / ih)
  const S = base * v.zoom
  const w = iw * S
  const h = ih * S
  const maxX = Math.max(0, w / 2 - hx)
  const maxY = Math.max(0, h / 2 - hy)
  return { w, h, maxX, maxY, tx: ((v.x - 50) / 50) * maxX, ty: ((v.y - 50) / 50) * maxY }
}

export const coverTransform = (l: CoverLayout, rotation: number) =>
  `translate(-50%, -50%) rotate(${rotation}deg) translate(${-l.tx}px, ${-l.ty}px)`

/** New x/y after the photo is dragged by (dx, dy) screen pixels. */
export function panBy(l: CoverLayout, v: CoverView, dx: number, dy: number): Pick<CoverView, 'x' | 'y'> {
  const r = (v.rotation * Math.PI) / 180
  const lx = dx * Math.cos(r) + dy * Math.sin(r)
  const ly = -dx * Math.sin(r) + dy * Math.cos(r)
  const tx = clamp(l.tx - lx, -l.maxX, l.maxX)
  const ty = clamp(l.ty - ly, -l.maxY, l.maxY)
  const round = (n: number) => Math.round(n * 10) / 10
  return { x: l.maxX > 0 ? round(50 + (tx / l.maxX) * 50) : v.x, y: l.maxY > 0 ? round(50 + (ty / l.maxY) * 50) : v.y }
}
