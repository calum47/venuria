'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { MAX_INSPO_IMAGES, prepareInspoImage, type InspoItem } from '@/lib/inspo'

/**
 * The picture gallery, shared by the planner page and the couple's page. The parent says how a picture is
 * stored (`onAdd`, `onRemove`); this component picks and resizes files, shows the grid and the full-size view.
 */
export default function InspoBoard({
  initial,
  canAdd,
  onAdd,
  onRemove,
}: {
  initial: InspoItem[]
  canAdd: boolean
  onAdd: (jpeg: Blob) => Promise<InspoItem>
  onRemove: (item: InspoItem) => Promise<void>
}) {
  const t = useTranslations('Inspo')
  const [items, setItems] = useState(initial)
  const [busy, setBusy] = useState(0)
  const [errors, setErrors] = useState<string[]>([])
  const [open, setOpen] = useState<number | null>(null)
  const [drag, setDrag] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const full = items.length >= MAX_INSPO_IMAGES

  async function addFiles(list: FileList | File[]) {
    const files = Array.from(list)
    if (files.length === 0) return
    setErrors([])
    const room = MAX_INSPO_IMAGES - items.length
    const errs: string[] = []
    if (files.length > room) errs.push(t('boardFull', { max: MAX_INSPO_IMAGES }))
    setBusy((n) => n + Math.min(files.length, Math.max(room, 0)))
    for (const file of files.slice(0, Math.max(room, 0))) {
      try {
        const jpeg = await prepareInspoImage(file, t)
        const item = await onAdd(jpeg)
        setItems((cur) => [...cur, item])
      } catch (e) {
        errs.push(`${file.name}: ${e instanceof Error && e.message ? e.message : t('uploadFailed')}`)
      } finally {
        setBusy((n) => n - 1)
      }
    }
    setErrors(errs)
  }

  async function remove(item: InspoItem) {
    if (!window.confirm(t('confirmRemove'))) return
    try {
      await onRemove(item)
      setItems((cur) => cur.filter((i) => i.id !== item.id))
      setOpen(null)
    } catch {
      setErrors([t('removeFailed')])
    }
  }

  const step = useCallback((d: number) => setOpen((o) => (o === null ? o : (o + d + items.length) % items.length)), [items.length])
  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      else if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, step])

  const current = open !== null ? items[open] : null

  return (
    <div className="space-y-4">
      {canAdd && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (!full) void addFiles(e.dataTransfer.files) }}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed px-5 py-4 transition ${drag ? 'border-brand-400 bg-brand-50' : 'border-gray-300 bg-white'}`}
        >
          <p className="text-sm text-gray-600">{busy > 0 ? t('uploading', { count: busy }) : t('dropHere')}</p>
          <button
            type="button"
            disabled={full || busy > 0}
            onClick={() => fileRef.current?.click()}
            className="rounded-full bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {t('addPictures')}
          </button>
          <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void addFiles(e.target.files ?? []); e.target.value = '' }} />
        </div>
      )}

      {errors.length > 0 && (
        <ul role="alert" className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {errors.map((e, i) => <li key={i}>{e}</li>)}
        </ul>
      )}

      {items.length === 0 ? (
        <p className="py-10 text-center text-sm text-gray-500">{t('empty')}</p>
      ) : (
        <div className="columns-2 gap-3 sm:columns-3 lg:columns-4 3xl:columns-6 [&>*]:mb-3">
          {items.map((item, i) => (
            <button key={item.id} type="button" onClick={() => setOpen(i)} className="block w-full break-inside-avoid overflow-hidden rounded-xl bg-gray-100 shadow-sm transition hover:shadow-md">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.url} alt={t('pictureAlt', { n: i + 1 })} loading="lazy" className="block h-auto w-full" />
            </button>
          ))}
        </div>
      )}

      {current && (
        <div role="dialog" aria-modal="true" aria-label={t('viewer')} className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setOpen(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={current.url} alt={t('pictureAlt', { n: (open ?? 0) + 1 })} className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          <div className="absolute right-4 top-4 flex gap-2" onClick={(e) => e.stopPropagation()}>
            {current.canDelete && (
              <button type="button" onClick={() => void remove(current)} className="rounded-full bg-white/90 px-3 py-1.5 text-sm text-red-700 hover:bg-white">{t('remove')}</button>
            )}
            <button type="button" onClick={() => setOpen(null)} className="rounded-full bg-white/90 px-3 py-1.5 text-sm text-gray-800 hover:bg-white">{t('close')}</button>
          </div>
          {items.length > 1 && (
            <>
              <button type="button" aria-label={t('previous')} onClick={(e) => { e.stopPropagation(); step(-1) }} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 px-3 py-2 text-lg text-gray-800 hover:bg-white">‹</button>
              <button type="button" aria-label={t('next')} onClick={(e) => { e.stopPropagation(); step(1) }} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 px-3 py-2 text-lg text-gray-800 hover:bg-white">›</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
