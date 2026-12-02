/** Inspo board: shared constants and the browser-side image preparation. */
import { fitWithin, sniffImage } from '@/lib/guests'
import type { Tr } from '@/i18n/types'

export const INSPO_BUCKET = 'inspo-board'
/** Largest original we accept (the bucket allows 10 MB per object). */
export const MAX_INSPO_BYTES = 10 * 1024 * 1024
export const MAX_INSPO_IMAGES = 100
/** Longest edge of the stored picture, px. */
export const INSPO_MAX_EDGE = 2000

/** `path` is the storage path (only needed to delete the file); `canDelete` is false for pictures this viewer may not remove. */
export type InspoItem = { id: string; url: string; path: string; byCouple: boolean; canDelete: boolean }

/**
 * Browser only: checks the real file type from its bytes (JPG, PNG or WebP) and redraws it as a JPEG
 * of at most INSPO_MAX_EDGE px. Redrawing drops EXIF (which can hold GPS). `t` is the "Inspo" translator.
 */
export async function prepareInspoImage(file: File, t: Tr): Promise<Blob> {
  if (file.size > MAX_INSPO_BYTES) throw new Error(t('tooBig', { max: MAX_INSPO_BYTES / 1024 / 1024 }))
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  if (!sniffImage(head)) throw new Error(t('badType'))
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(t('unreadable'))
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height, INSPO_MAX_EDGE)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error(t('unreadable'))
  }
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw new Error(t('unreadable'))
  if (blob.size > MAX_INSPO_BYTES) throw new Error(t('tooBig', { max: MAX_INSPO_BYTES / 1024 / 1024 }))
  return blob
}
