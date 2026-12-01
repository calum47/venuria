import type { SupabaseClient } from '@supabase/supabase-js'
import { fontOption, normalizePdfStyle, type PdfFontKey } from './style'
import type { ExportBranding } from './jpgLogo'
import type { PdfFontData, PdfLogo } from './types'
import type { Tr } from '@/i18n/types'
import { GUEST_PHOTOS_BUCKET } from '@/lib/guests'

/** Browser-only helpers: fetch the font files and the team logo that the PDF/JPG exports embed. */

export const LOGO_BUCKET = 'team-logos'
/** The bucket allows 1 MB; stay clear of it after re-encoding. */
const MAX_LOGO_BYTES = 900 * 1024
/** Longest side of the stored logo, px. Plenty for a 32 pt-tall mark printed at 300 dpi. */
const MAX_LOGO_SIDE = 800

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

const fontCache = new Map<PdfFontKey, Promise<PdfFontData | null>>()

/** Base64 TTFs of a font (cached for the session). Null for Helvetica, or when the files cannot be fetched. */
export function loadFontData(key: PdfFontKey): Promise<PdfFontData | null> {
  const files = fontOption(key).files
  if (!files) return Promise.resolve(null)
  let p = fontCache.get(key)
  if (!p) {
    p = (async () => {
      try {
        const [n, b] = await Promise.all(
          [files.normal, files.bold].map(async (f) => {
            const res = await fetch(`/fonts/pdf/${f}`)
            if (!res.ok) throw new Error(`Font ${f}: HTTP ${res.status}`)
            return toBase64(await res.arrayBuffer())
          }),
        )
        return { normal: n, bold: b }
      } catch (e) {
        console.error('Could not load the PDF font; falling back to Helvetica.', e)
        fontCache.delete(key) // let a later attempt retry
        return null
      }
    })()
    fontCache.set(key, p)
  }
  return p
}

function loadImage(src: string, t?: Tr): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(t ? t('errFileRead') : 'This file could not be read as an image.'))
    img.src = src
  })
}

function drawScaled(img: HTMLImageElement, whiteBackground: boolean, t?: Tr): HTMLCanvasElement {
  const w0 = img.naturalWidth
  const h0 = img.naturalHeight
  const scale = Math.min(1, MAX_LOGO_SIDE / Math.max(w0, h0))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w0 * scale))
  canvas.height = Math.max(1, Math.round(h0 * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t ? t('errNoCanvas') : 'This browser cannot process images.')
  if (whiteBackground) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number | undefined, t: Tr): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t('errEncode')))), type, quality))
}

/** Turns a picked image (PNG, JPG, WebP, SVG) into a bounded PNG (JPG if too large), so jsPDF never sees SVG/WebP and the 1 MB bucket limit holds. */
export async function prepareLogoFile(file: File, t: Tr): Promise<{ blob: Blob; ext: 'png' | 'jpg' }> {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) throw new Error(t('errFormat'))
  if (file.size > 8 * 1024 * 1024) throw new Error(t('errTooLarge'))
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url, t)
    if (!img.naturalWidth || !img.naturalHeight) throw new Error(t('errNoSize'))
    const png = await canvasBlob(drawScaled(img, false, t), 'image/png', undefined, t)
    if (png.size <= MAX_LOGO_BYTES) return { blob: png, ext: 'png' }
    const jpg = await canvasBlob(drawScaled(img, true, t), 'image/jpeg', 0.9, t)
    if (jpg.size > MAX_LOGO_BYTES) throw new Error(t('errTooDetailed'))
    return { blob: jpg, ext: 'jpg' }
  } finally {
    URL.revokeObjectURL(url)
  }
}

const logoCache = new Map<string, Promise<PdfLogo | null>>()

/** Downloads the team logo (private bucket, RLS-checked) and returns it ready to draw. Null when it cannot be read. */
export function loadLogo(supabase: SupabaseClient, path: string): Promise<PdfLogo | null> {
  let p = logoCache.get(path)
  if (!p) {
    p = (async () => {
      const url = await (async () => {
        const { data, error } = await supabase.storage.from(LOGO_BUCKET).download(path)
        if (error || !data) throw new Error(error?.message ?? 'Logo not found.')
        return URL.createObjectURL(data)
      })().catch((e) => {
        console.error('Could not load the team logo.', e)
        return null
      })
      if (!url) return null
      try {
        const img = await loadImage(url)
        // Re-encoded as PNG so every source format (incl. WebP) draws the same way in jsPDF.
        const canvas = drawScaled(img, false)
        return { dataUrl: canvas.toDataURL('image/png'), format: 'PNG' as const, widthPx: canvas.width, heightPx: canvas.height }
      } catch (e) {
        console.error('Could not decode the team logo.', e)
        return null
      } finally {
        URL.revokeObjectURL(url)
      }
    })().then((r) => {
      if (!r) logoCache.delete(path)
      return r
    })
    logoCache.set(path, p)
  }
  return p
}

let brandPromise: Promise<PdfLogo | null> | null = null

/** The Venuria mark printed on every export (public/brand/venuria-mark.png). Null if it cannot be fetched; exports then print the name as text. */
export function loadBrandMark(): Promise<PdfLogo | null> {
  if (!brandPromise) {
    brandPromise = (async () => {
      try {
        const res = await fetch('/brand/venuria-mark.png')
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        try {
          const img = await loadImage(url)
          const canvas = document.createElement('canvas')
          canvas.width = img.naturalWidth
          canvas.height = img.naturalHeight
          canvas.getContext('2d')?.drawImage(img, 0, 0)
          return { dataUrl: canvas.toDataURL('image/png'), format: 'PNG' as const, widthPx: canvas.width, heightPx: canvas.height }
        } finally {
          URL.revokeObjectURL(url)
        }
      } catch (e) {
        console.error('Could not load the Venuria mark.', e)
        brandPromise = null // allow a retry next time
        return null
      }
    })()
  }
  return brandPromise
}

/** What is printed besides the plan on a JPG: the Venuria mark always, and the team logo if set and readable by the caller. Never throws. */
export async function loadExportBrandingForProject(supabase: SupabaseClient, projectId: string): Promise<ExportBranding> {
  const brand = await loadBrandMark()
  try {
    const { data: project } = await supabase.from('projects').select('team_id').eq('id', projectId).maybeSingle()
    const teamId = (project as { team_id: string | null } | null)?.team_id
    if (!teamId) return { team: null, brand }
    const { data: team, error } = await supabase.from('teams').select('export_style, logo_path').eq('id', teamId).maybeSingle()
    const row = team as { export_style: unknown; logo_path: string | null } | null
    if (error || !row?.logo_path) return { team: null, brand }
    const style = normalizePdfStyle(row.export_style)
    if (!style.showLogo) return { team: null, brand }
    const logo = await loadLogo(supabase, row.logo_path)
    return { team: logo ? { logo, position: style.logoPosition, size: style.logoSize } : null, brand }
  } catch (e) {
    console.error('Could not load the team logo for the JPG.', e)
    return { team: null, brand }
  }
}

const PHOTO_SIDE = 320

/**
 * Photos of the guests on the VIPs & speeches page: downloaded from the private guest-photos bucket (RLS-checked),
 * cropped to a centred square and re-encoded as JPEG. A photo that cannot be read is left out (the page shows initials).
 */
export async function loadGuestPhotos(supabase: SupabaseClient, guests: { id: string; photoPath: string | null; vip: boolean; speech: boolean }[]): Promise<Record<string, PdfLogo>> {
  const wanted = guests.filter((g) => (g.vip || g.speech) && g.photoPath)
  const out: Record<string, PdfLogo> = {}
  await Promise.all(
    wanted.map(async (g) => {
      let url: string | null = null
      try {
        const { data, error } = await supabase.storage.from(GUEST_PHOTOS_BUCKET).download(g.photoPath!)
        if (error || !data) return
        url = URL.createObjectURL(data)
        const img = await loadImage(url)
        const side = Math.min(img.naturalWidth, img.naturalHeight)
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = Math.min(PHOTO_SIDE, side)
        const ctx = canvas.getContext('2d')
        if (!ctx) return
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
        out[g.id] = { dataUrl: canvas.toDataURL('image/jpeg', 0.85), format: 'JPEG', widthPx: canvas.width, heightPx: canvas.height }
      } catch (e) {
        console.error('Could not load a guest photo.', e)
      } finally {
        if (url) URL.revokeObjectURL(url)
      }
    }),
  )
  return out
}
