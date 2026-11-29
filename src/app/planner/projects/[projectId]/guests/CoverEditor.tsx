'use client'

import { useCallback, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import CoverImage, { type CoverMetrics } from '@/components/rsvp/CoverImage'
import { COVER_ZOOM_MAX, DEFAULT_COVER_VIEW, clamp, coverLayout, normRotation, panBy, sameMobile, sameView, type CoverView } from '@/lib/coverFrame'
import { TEXT, type Lang } from '@/lib/rsvpText'

const pill = (on: boolean) => `rounded-full border px-3 py-1 text-xs ${on ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`
const btn = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'

function longDate(iso: string, lang: Lang): string {
  const locale = lang === 'en' ? 'en-GB' : lang === 'fr' ? 'fr-FR' : 'es-ES'
  return new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
}

/**
 * Frames the cover photo: drag to move, zoom, rotate. The preview is the guest page's hero, names included,
 * so what is seen here is what guests get. Nothing is saved until "Save position".
 */
export default function CoverEditor({
  url, saved, savedPhone, lang, coupleNames, venueName, eventDate, disabled, onSave,
}: {
  url: string
  saved: CoverView
  /** Separate phone framing; null = phones use the computer one. */
  savedPhone: CoverView | null
  lang: Lang
  coupleNames: string | null
  venueName: string | null
  eventDate: string | null
  disabled?: boolean
  onSave: (v: CoverView, phone: CoverView | null) => Promise<void>
}) {
  const t = useTranslations('Rsvp')
  const [desktopView, setDesktopView] = useState<CoverView>(saved)
  // null = phones share the computer framing
  const [phoneView, setPhoneView] = useState<CoverView | null>(savedPhone)
  const [phone, setPhone] = useState(false)
  // The framing being edited: the phone's own when the phone tab has one, otherwise the computer's.
  const separate = phone && phoneView !== null
  const view = separate ? phoneView : desktopView
  const setView = (f: (v: CoverView) => CoverView) => (separate ? setPhoneView((p) => (p ? f(p) : p)) : setDesktopView(f))
  const [saving, setSaving] = useState(false)
  const metrics = useRef<CoverMetrics | null>(null)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const onMetrics = useCallback((m: CoverMetrics) => { metrics.current = m }, [])

  const dirty = !sameView(desktopView, saved) || !sameMobile(phoneView, savedPhone)
  const names = coupleNames?.trim()
  const title = names || venueName || TEXT[lang].invited
  const subtitle = [names ? venueName : null, eventDate ? longDate(eventDate, lang) : null].filter(Boolean).join(' · ')

  const move = (dx: number, dy: number) => {
    const m = metrics.current
    if (!m || (phone && !separate)) return
    setView((v) => ({ ...v, ...panBy(coverLayout(m.W, m.H, m.iw, m.ih, v), v, dx, dy) }))
  }

  const fine = view.rotation - 90 * Math.round(view.rotation / 90)
  const setRotation = (deg: number) => setView((v) => ({ ...v, rotation: normRotation(deg) }))

  const save = async () => {
    setSaving(true)
    try { await onSave(desktopView, phoneView) } finally { setSaving(false) }
  }

  return (
    <div className="space-y-3">
      <div
        className={`relative mx-auto w-full cursor-grab touch-none select-none overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 shadow-sm active:cursor-grabbing ${phone ? 'max-w-[22rem] aspect-[5/6]' : 'max-w-3xl aspect-[2/1]'}`}
        tabIndex={0}
        role="group"
        aria-label={t('coverDragHint')}
        onPointerDown={(e) => { drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || d.id !== e.pointerId) return
          move(e.clientX - d.x, e.clientY - d.y)
          d.x = e.clientX
          d.y = e.clientY
        }}
        onPointerUp={() => { drag.current = null }}
        onPointerCancel={() => { drag.current = null }}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 40 : 10
          const k: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }
          if (k[e.key]) { e.preventDefault(); move(...k[e.key]) }
        }}
      >
        <CoverImage url={url} view={desktopView} mobileView={phoneView} forcePhone={phone} onMetrics={onMetrics} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/10" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 space-y-1 px-4 pb-5 text-center text-white">
          <p className="text-[10px] uppercase tracking-[0.25em] text-white/85">{TEXT[lang].invited}</p>
          <h3 className={`font-medium leading-tight ${phone ? 'text-3xl' : 'text-4xl'}`}>{title}</h3>
          {subtitle && <p className="text-xs text-white/90">{subtitle}</p>}
        </div>
      </div>

      <p className="mx-auto max-w-3xl text-[11px] text-gray-400">{phone && !separate ? t('coverPhoneShared') : t('coverDragHint')}</p>

      <div className={`mx-auto flex max-w-3xl flex-wrap items-end gap-x-5 gap-y-3 ${phone && !separate ? 'pointer-events-none opacity-40' : ''}`}>
        <label className="min-w-[8rem] flex-1 text-xs text-gray-600">
          {t('coverZoom')} <span className="tabular-nums text-gray-400">{Math.round(view.zoom * 100)}%</span>
          <input
            type="range" min={1} max={COVER_ZOOM_MAX} step={0.01} value={view.zoom}
            onChange={(e) => setView((v) => ({ ...v, zoom: clamp(Number(e.target.value), 1, COVER_ZOOM_MAX) }))}
            className="mt-1 block w-full accent-brand-600"
          />
        </label>
        <div className="flex items-center gap-1.5 text-xs text-gray-600">
          <span>{t('coverRotate')}</span>
          <button type="button" className={btn} aria-label={t('coverRotateLeft')} onClick={() => setRotation(view.rotation - 90)}>⟲</button>
          <button type="button" className={btn} aria-label={t('coverRotateRight')} onClick={() => setRotation(view.rotation + 90)}>⟳</button>
        </div>
        <label className="min-w-[8rem] flex-1 text-xs text-gray-600">
          {t('coverTilt')} <span className="tabular-nums text-gray-400">{fine.toFixed(1)}°</span>
          <input
            type="range" min={-15} max={15} step={0.5} value={fine}
            onChange={(e) => setRotation(90 * Math.round(view.rotation / 90) + Number(e.target.value))}
            className="mt-1 block w-full accent-brand-600"
          />
        </label>
      </div>

      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2">
        <button type="button" aria-pressed={!phone} className={pill(!phone)} onClick={() => setPhone(false)}>{t('viewComputer')}</button>
        <button type="button" aria-pressed={phone} className={pill(phone)} onClick={() => setPhone(true)}>{t('viewPhone')}</button>
        {phone && (
          <button type="button" aria-pressed={separate} className={pill(separate)} onClick={() => setPhoneView(separate ? null : desktopView)}>
            {separate && '✓ '}{t('coverPhoneOwn')}
          </button>
        )}
        <span className="flex-1" />
        {!sameView(view, DEFAULT_COVER_VIEW) && <button type="button" className="text-xs text-gray-500 underline hover:text-gray-800" onClick={() => setView(() => DEFAULT_COVER_VIEW)}>{t('coverReset')}</button>}
        {dirty && <span className="text-xs text-amber-700">{t('unsaved')}</span>}
        <button type="button" onClick={save} disabled={!dirty || saving || disabled} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{saving ? t('saving') : t('coverSave')}</button>
      </div>
    </div>
  )
}
