/**
 * Browser-only: turns the picked photo into a small JPEG. Redrawing on a canvas drops EXIF (it can hold GPS),
 * and the real file type is checked from its bytes.
 */
import { MAX_PHOTO_BYTES, MAX_SOURCE_PHOTO_BYTES, PHOTO_MAX_EDGE, fitWithin, sniffImage } from '@/lib/guests'
import type { Tr } from '@/i18n/types'

export async function prepareGuestPhoto(file: File, t: Tr, maxEdge: number = PHOTO_MAX_EDGE): Promise<Blob> {
  if (file.size > MAX_SOURCE_PHOTO_BYTES) throw new Error(t('photoTooBig'))

  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  if (!sniffImage(head)) throw new Error(t('photoBadType'))

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(t('photoUnreadable'))
  }

  const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    bitmap.close()
    throw new Error(t('photoNoResize'))
  }
  ctx.fillStyle = '#ffffff' // JPEG has no transparency — a transparent PNG would turn black
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
  if (!blob) throw new Error(t('photoProcess'))
  if (blob.size > MAX_PHOTO_BYTES) throw new Error(t('photoStillBig'))
  return blob
}
