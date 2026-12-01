'use client'

import { useEffect, useState, type ReactNode } from 'react'
import type { DbProjectRsvp, DbRsvpEvent, DbRsvpHotel, DbRsvpPhoto } from '@/types/db'
import {
  addAreaPhoto,
  createEvent,
  createHotel,
  deleteAreaPhoto,
  deleteEvent,
  deleteHotel,
  removeCoverPhoto,
  removeHotelImage,
  saveRsvpContent,
  setCoverPhoto,
  setHotelImage,
  updateAreaPhotoCaption,
  translateRsvpText,
  updateEvent,
  updateHotel,
  type EventInput,
  type HotelInput,
  type RsvpContentPatch,
} from '@/lib/supabase/rsvpQueries'
import { prepareGuestPhoto } from '@/lib/guestPhoto'
import { useLocale, useTranslations } from 'next-intl'
import type { Locale } from '@/i18n/config'
import { formatDateNoWeekday } from '@/lib/projectDates'
import { MAX_AREA_PHOTOS, MAX_EVENTS, MAX_HOTELS, RSVP_COVER_EDGE, RSVP_PHOTO_EDGE, normalizeWebUrl } from '@/lib/rsvpContent'
import { mobileViewOf, viewOf, type CoverView } from '@/lib/coverFrame'
import CoverEditor from './CoverEditor'
import type { RsvpSectionKey } from '@/lib/rsvpSections'

const input = 'rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm text-gray-900'
const btn = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const btnPrimary = 'rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50'

function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : fallback
}

type Located = { lat: number; lng: number } | null

/** Looks up a place from its Maps link or address. Never throws, so a failed lookup can't block saving. */
async function locatePlace(input: { mapsUrl: string | null; address: string | null; name?: string | null }): Promise<{ point: Located; unreachable: boolean }> {
  if (!input.mapsUrl && !input.address) return { point: null, unreachable: false }
  try {
    const res = await fetch('/api/rsvp/locate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) })
    const body = (await res.json()) as { ok: boolean; lat?: number; lng?: number; reason?: string }
    if (body.ok && typeof body.lat === 'number' && typeof body.lng === 'number') return { point: { lat: body.lat, lng: body.lng }, unreachable: false }
    return { point: null, unreachable: body.reason === 'unreachable' }
  } catch {
    return { point: null, unreachable: true }
  }
}

type Props = {
  projectId: string
  teamId: string
  origin: string
  cfg: DbProjectRsvp | null
  onCfg: (c: DbProjectRsvp) => void
  initialPhotos: DbRsvpPhoto[]
  initialHotels: DbRsvpHotel[]
  initialEvents: DbRsvpEvent[]
  /** The wedding date, used as the day of a new day-by-day entry. */
  eventDate: string | null
  /** Signed URLs (path → URL) for the images already saved. */
  initialUrls: Record<string, string>
  coupleNames: string | null
  venueName: string | null
  /** Told whenever a section has typed changes that are not saved yet, or an entry/hotel form is open. */
  onDirty?: (dirty: boolean) => void
  /** Welcome note (typed here, saved with its own button). */
  welcome: string
  onWelcome: (v: string) => void
  onSaveWelcome: () => Promise<void>
  /** Order of the page's blocks; a move is saved straight away. */
  order: RsvpSectionKey[]
  onMove: (key: RsvpSectionKey, dir: -1 | 1) => Promise<void>
  /** Opens another tab of RSVP setup (the answer form's settings live on Answers, the live schedule on On the day). */
  onGoTab: (tab: 'answers' | 'page' | 'day') => void
}

/** A button that opens the file picker; resets so the same file can be picked twice. */
function FilePick({ label, disabled, onFile }: { label: string; disabled?: boolean; onFile: (f: File) => void }) {
  return (
    <label className={`${btn} inline-block cursor-pointer ${disabled ? 'pointer-events-none opacity-50' : ''}`}>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onFile(f)
        }}
      />
      {label}
    </label>
  )
}

function Thumb({ url, alt, className }: { url: string | undefined; alt: string; className: string }) {
  const t = useTranslations('Rsvp')
  if (!url) return <div className={`${className} flex items-center justify-center bg-gray-100 text-[10px] text-gray-400`}>{t('noPreview')}</div>
  // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket, not a local asset
  return <img src={url} alt={alt} className={`${className} object-cover`} />
}

/** Content of the RSVP page: cover, programme, big day, area and hotels. Each section can be switched off without losing its text. */
export default function RsvpContentEditor({ projectId, teamId, cfg, onCfg, initialPhotos, initialHotels, initialEvents, eventDate, initialUrls, coupleNames, venueName, onDirty, welcome, onWelcome, onSaveWelcome, order, onMove, onGoTab }: Props) {
  const locale = useLocale() as Locale
  const t = useTranslations('Rsvp')
  const tg = useTranslations('Guests')
  const [urls, setUrls] = useState<Record<string, string>>(initialUrls)
  const [photos, setPhotos] = useState<DbRsvpPhoto[]>(initialPhotos)
  const [hotels, setHotels] = useState<DbRsvpHotel[]>(initialHotels)
  const [events, setEvents] = useState<DbRsvpEvent[]>(initialEvents)
  const [addingEvent, setAddingEvent] = useState(false)
  const [editingEvent, setEditingEvent] = useState<string | null>(null)
  const [translating, setTranslating] = useState(false)
  const [schedule, setSchedule] = useState(cfg?.schedule ?? '')
  const [scheduleTitle, setScheduleTitle] = useState(cfg?.schedule_title ?? '')
  const [mapUrl, setMapUrl] = useState(cfg?.map_url ?? '')
  const [mapAddress, setMapAddress] = useState(cfg?.map_address ?? '')
  const [notice, setNotice] = useState<string | null>(null)
  const [areaText, setAreaText] = useState(cfg?.area_text ?? '')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [addingHotel, setAddingHotel] = useState(false)
  // Which sections are expanded. Their content stays mounted when collapsed, so nothing typed is lost.
  const [openSecs, setOpenSecs] = useState<Record<string, boolean>>({})
  const [editingHotel, setEditingHotel] = useState<string | null>(null)

  const showDetails = cfg?.show_details ?? true
  const showArea = cfg?.show_area ?? true
  const showSchedule = cfg?.show_schedule ?? true
  const showHotels = cfg?.show_hotels ?? true
  const showMap = cfg?.show_map ?? false
  const mapAddressDirty = (mapAddress.trim() || null) !== (cfg?.map_address ?? null)

  const scheduleDirty =
    (schedule.trim() || null) !== (cfg?.schedule ?? null) ||
    (scheduleTitle.trim() || null) !== (cfg?.schedule_title ?? null) ||
    (mapUrl.trim() || null) !== (cfg?.map_url ?? null)
  const areaDirty = (areaText.trim() || null) !== (cfg?.area_text ?? null)
  const eventsOpen = addingEvent || editingEvent !== null
  const hotelsOpen = addingHotel || editingHotel !== null
  const welcomeDirty = (welcome.trim() || null) !== (cfg?.welcome_message ?? null)
  const anyDirty = scheduleDirty || areaDirty || mapAddressDirty || eventsOpen || hotelsOpen || welcomeDirty
  useEffect(() => {
    onDirty?.(anyDirty)
  }, [anyDirty, onDirty])

  const run = async (key: string, fn: () => Promise<void>) => {
    setError(null)
    setNotice(null)
    setBusy(key)
    try {
      await fn()
    } catch (e) {
      setError(errMsg(e, tg('somethingWrong')))
    } finally {
      setBusy(null)
    }
  }

  const save = async (patch: RsvpContentPatch) => onCfg(await saveRsvpContent(projectId, patch))
  /** Translates whatever text has no up-to-date translation. A failure never undoes the save. */
  const translateAfter = async () => {
    const r = await translateRsvpText(projectId)
    if (r !== 'ok') setNotice(r === 'not_configured' ? t('translateNotConfigured') : t('translateFailed'))
  }
  const addUrl = (path: string, url: string | null) => url && setUrls((u) => ({ ...u, [path]: url }))

  /** Saves the venue address and finds the venue on the map (link first, address if the link gives nothing). */
  const saveMapAddress = () =>
    run('map-address', async () => {
      const address = mapAddress.trim() || null
      const r = await locatePlace({ mapsUrl: cfg?.map_url ?? null, address })
      await save({ map_address: address, map_lat: r.point?.lat ?? null, map_lng: r.point?.lng ?? null })
      if (!r.point && (cfg?.map_url || address)) setNotice(r.unreachable ? t('mapLookupUnreachable') : t('mapVenueMissing'))
    })

  /** Switching the map on: every place that has no position yet is looked up now. */
  const toggleMap = (on: boolean) =>
    run('toggle-map', async () => {
      let patch: RsvpContentPatch = { show_map: on }
      let unreachable = false
      if (on) {
        if (cfg?.map_lat == null && (cfg?.map_url || cfg?.map_address)) {
          const r = await locatePlace({ mapsUrl: cfg?.map_url ?? null, address: cfg?.map_address ?? null })
          unreachable ||= r.unreachable
          patch = { ...patch, map_lat: r.point?.lat ?? null, map_lng: r.point?.lng ?? null }
        }
        const found: DbRsvpHotel[] = []
        for (const h of hotels) {
          if (h.lat != null || !(h.maps_url || h.address)) continue
          const r = await locatePlace({ mapsUrl: h.maps_url, address: h.address, name: h.name })
          unreachable ||= r.unreachable
          if (r.point) found.push(await updateHotel(h.id, { name: h.name, address: h.address, url: h.url, booking_note: h.booking_note, description: h.description, maps_url: h.maps_url, lat: r.point.lat, lng: r.point.lng }))
        }
        if (found.length > 0) setHotels((prev) => prev.map((x) => found.find((f) => f.id === x.id) ?? x))
      }
      await save(patch)
      if (unreachable) setNotice(t('mapLookupUnreachable'))
    })

  const saveSchedule = () =>
    run('schedule', async () => {
      const link = normalizeWebUrl(mapUrl, tg)
      if (!link.ok) throw new Error(t('mapLinkError', { error: link.error }))
      // The venue's position is looked up again whenever its map link changes (or was never found).
      const linkChanged = (link.url ?? null) !== (cfg?.map_url ?? null)
      let position: { map_lat: number | null; map_lng: number | null } | Record<string, never> = {}
      if (linkChanged || cfg?.map_lat == null) {
        const r = await locatePlace({ mapsUrl: link.url, address: cfg?.map_address ?? null })
        position = { map_lat: r.point?.lat ?? null, map_lng: r.point?.lng ?? null }
        if (!r.point && (link.url || cfg?.map_address)) setNotice(r.unreachable ? t('mapLookupUnreachable') : t('mapVenueMissing'))
      }
      await save({ schedule: schedule.trim() || null, schedule_title: scheduleTitle.trim() || null, map_url: link.url, ...position })
      setMapUrl(link.url ?? '')
      await translateAfter()
    })

  const saveArea = () =>
    run('area', async () => {
      await save({ area_text: areaText.trim() || null })
      await translateAfter()
    })

  const toggle = (key: 'show_details' | 'show_schedule' | 'show_area' | 'show_hotels', value: boolean) => run(`toggle-${key}`, () => save({ [key]: value }))

  const saveCoverView = (v: CoverView, m: CoverView | null) =>
    run('cover-view', async () => {
      await save({ cover_zoom: v.zoom, cover_x: v.x, cover_y: v.y, cover_rotation: v.rotation, cover_m_zoom: m?.zoom ?? null, cover_m_x: m?.x ?? null, cover_m_y: m?.y ?? null, cover_m_rotation: m?.rotation ?? null })
    })

  const pickCover = (file: File) =>
    run('cover', async () => {
      const jpeg = await prepareGuestPhoto(file, tg, RSVP_COVER_EDGE)
      const r = await setCoverPhoto({ teamId, projectId, jpeg, previousPath: cfg?.cover_path ?? null })
      onCfg(r.cfg)
      if (r.cfg.cover_path) addUrl(r.cfg.cover_path, r.url)
    })

  const dropCover = () =>
    run('cover', async () => {
      if (cfg?.cover_path) onCfg(await removeCoverPhoto(projectId, cfg.cover_path))
    })

  const pickAreaPhoto = (file: File) =>
    run('photo', async () => {
      const jpeg = await prepareGuestPhoto(file, tg, RSVP_PHOTO_EDGE)
      const position = photos.reduce((m, p) => Math.max(m, p.position), 0) + 1
      const r = await addAreaPhoto({ teamId, projectId, jpeg, position })
      setPhotos((prev) => [...prev, r.photo])
      addUrl(r.photo.path, r.url)
    })

  const saveCaption = (p: DbRsvpPhoto, caption: string) => {
    if ((caption.trim() || null) === p.caption) return
    return run(`cap-${p.id}`, async () => {
      const u = await updateAreaPhotoCaption(p.id, caption)
      setPhotos((prev) => prev.map((x) => (x.id === u.id ? u : x)))
      await translateAfter()
    })
  }

  const dropPhoto = (p: DbRsvpPhoto) =>
    run(`photo-${p.id}`, async () => {
      await deleteAreaPhoto(p)
      setPhotos((prev) => prev.filter((x) => x.id !== p.id))
    })

  const saveHotel = (id: string | null, form: Omit<HotelInput, 'lat' | 'lng'>) =>
    run('hotel', async () => {
      // Looked up again when the link or address changed, or when it was never found; otherwise the saved position stays.
      const before = id ? hotels.find((h) => h.id === id) : null
      const changed = !before || before.maps_url !== form.maps_url || before.address !== form.address || before.name !== form.name
      let lat = before?.lat ?? null
      let lng = before?.lng ?? null
      if (changed || lat == null) {
        const r = await locatePlace({ mapsUrl: form.maps_url, address: form.address, name: form.name })
        lat = r.point?.lat ?? null
        lng = r.point?.lng ?? null
        if (!r.point && (form.maps_url || form.address)) setNotice(r.unreachable ? t('mapLookupUnreachable') : t('mapHotelNotFoundSaved', { name: form.name }))
      }
      const data: HotelInput = { ...form, lat, lng }
      if (id) {
        const u = await updateHotel(id, data)
        setHotels((prev) => prev.map((x) => (x.id === u.id ? u : x)))
        setEditingHotel(null)
      } else {
        const position = hotels.reduce((m, h) => Math.max(m, h.position), 0) + 1
        const c = await createHotel(projectId, data, position)
        setHotels((prev) => [...prev, c])
        setAddingHotel(false)
      }
      await translateAfter()
    })

  const saveEvent = (id: string | null, data: EventInput) =>
    run('event', async () => {
      if (id) {
        const u = await updateEvent(id, data)
        setEvents((prev) => prev.map((x) => (x.id === u.id ? u : x)))
        setEditingEvent(null)
      } else {
        const position = events.reduce((m, e) => Math.max(m, e.position), 0) + 1
        const c = await createEvent(projectId, data, position)
        setEvents((prev) => [...prev, c])
        setAddingEvent(false)
      }
      await translateAfter()
    })

  const dropEvent = (e: DbRsvpEvent) =>
    run(`event-${e.id}`, async () => {
      await deleteEvent(e.id)
      setEvents((prev) => prev.filter((x) => x.id !== e.id))
    })

  /** Translates whatever has no translation yet, and says so: this is also how older text gets translated. */
  const translateNow = async () => {
    setError(null)
    setNotice(null)
    setTranslating(true)
    const r = await translateRsvpText(projectId)
    setTranslating(false)
    setNotice(r === 'ok' ? t('translateDone') : r === 'not_configured' ? t('translateNotConfigured') : t('translateFailed'))
  }

  // Text written before translations existed has none yet: translate it as soon as the planner opens this page.
  useEffect(() => {
    void (async () => {
      const r = await translateRsvpText(projectId)
      if (r === 'failed') setNotice(t('translateFailed'))
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on opening
  }, [])

  const dropHotel = (h: DbRsvpHotel) =>
    run(`hotel-${h.id}`, async () => {
      await deleteHotel(h)
      setHotels((prev) => prev.filter((x) => x.id !== h.id))
    })

  const pickHotelImage = (h: DbRsvpHotel, file: File) =>
    run(`hotel-${h.id}`, async () => {
      const jpeg = await prepareGuestPhoto(file, tg, RSVP_PHOTO_EDGE)
      const r = await setHotelImage({ teamId, projectId, hotelId: h.id, jpeg, previousPath: h.image_path })
      setHotels((prev) => prev.map((x) => (x.id === r.hotel.id ? r.hotel : x)))
      if (r.hotel.image_path) addUrl(r.hotel.image_path, r.url)
    })

  const dropHotelImage = (h: DbRsvpHotel) =>
    run(`hotel-${h.id}`, async () => {
      if (!h.image_path) return
      const u = await removeHotelImage(h.id, h.image_path)
      setHotels((prev) => prev.map((x) => (x.id === u.id ? u : x)))
    })

  /** Small on/off switch beside a section's name: whether the block shows on the guest page (saved at once). */
  const shownSwitch = (on: boolean, onChange: (v: boolean) => void, label: string) => (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={busy !== null}
      onClick={() => onChange(!on)}
      className="flex shrink-0 items-center gap-1.5 rounded-full px-1.5 py-0.5 text-[11px] text-gray-500 hover:bg-gray-50 disabled:opacity-50"
    >
      <span className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${on ? 'bg-brand-600' : 'bg-gray-300'}`} aria-hidden>
        <span className={`absolute h-3 w-3 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-3.5' : 'translate-x-0.5'}`} />
      </span>
      {on ? t('shownOnPage') : t('hiddenOnPage')}
    </button>
  )

  /** One row of the page's block list: open/close, name, unsaved tag, shown switch, and ↑ ↓ to reorder (saved at once). */
  const secHeader = (key: string, title: string, toggleEl: ReactNode, tip?: string, unsaved = false, move?: RsvpSectionKey) => {
    const i = move ? order.indexOf(move) : -1
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <button
          type="button"
          onClick={() => setOpenSecs((o) => ({ ...o, [key]: !o[key] }))}
          aria-expanded={!!openSecs[key]}
          title={tip}
          className="flex min-w-0 items-center gap-2 text-left text-sm font-medium text-gray-900"
        >
          <span aria-hidden className={`text-[10px] text-gray-400 transition-transform ${openSecs[key] ? 'rotate-90' : ''}`}>▶</span>
          <span className="truncate">{title}</span>
        </button>
        {unsaved && <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">{tg('unsavedShort')}</span>}
        {toggleEl}
        <span className="flex-1" />
        {move && (
          <span className="flex shrink-0 items-center">
            <button type="button" aria-label={t('moveUp', { name: title })} disabled={busy !== null || i <= 0} onClick={() => run('order', () => onMove(move, -1))} className="rounded px-1.5 py-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-25">↑</button>
            <button type="button" aria-label={t('moveDown', { name: title })} disabled={busy !== null || i < 0 || i >= order.length - 1} onClick={() => run('order', () => onMove(move, 1))} className="rounded px-1.5 py-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-25">↓</button>
          </span>
        )}
      </div>
    )
  }
  const body = (key: string) => (openSecs[key] ? 'space-y-3 pt-3' : 'hidden')
  const row = 'rounded-2xl border border-gray-200 bg-white px-4 py-3'

  /** A small "⋯" menu (native <details>, closes when an item is picked). */
  const menu = (items: ReactNode, label: string) => (
    <details className="relative">
      <summary aria-label={label} className="flex h-7 w-7 cursor-pointer list-none items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 [&::-webkit-details-marker]:hidden">⋯</summary>
      <div className="absolute right-0 z-20 mt-1 flex w-44 flex-col gap-1 rounded-xl border border-gray-200 bg-white p-1.5 shadow-lg [&>*]:w-full [&>*]:text-left" onClick={(e) => { if ((e.target as Element).closest('button')) (e.currentTarget.parentElement as HTMLDetailsElement).removeAttribute('open') }}>
        {items}
      </div>
    </details>
  )

  const blocks: Record<RsvpSectionKey, ReactNode> = {
    form: (
      <div key="form" className={row}>
        {secHeader('form', tg('section_form'), null, undefined, false, 'form')}
        <p className="mt-1 text-xs text-gray-500">
          {t('formRowHelp')}{' '}
          <button type="button" onClick={() => onGoTab('answers')} className="text-brand-700 hover:underline">{t('goToAnswers')} →</button>
        </p>
      </div>
    ),
    details: (
      <div key="details" className={row}>
        {secHeader('events', t('dayByDayCount', { count: events.length, max: MAX_EVENTS }), shownSwitch(showDetails, (v) => toggle('show_details', v), t('showOnPage')), t('dayByDayHelp'), eventsOpen, 'details')}
        <div className={body('events')}>
          {events.map((e) =>
            editingEvent === e.id ? (
              <EventForm key={e.id} initial={e} defaultDate={eventDate} busy={busy === 'event'} onSave={(d) => saveEvent(e.id, d)} onCancel={() => setEditingEvent(null)} />
            ) : (
              <div key={e.id} className="flex items-start gap-3 rounded-xl border border-gray-100 bg-gray-50/60 p-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs text-gray-500">
                    {[e.event_date ? formatDateNoWeekday(e.event_date, locale) : null, e.starts_at && e.ends_at ? `${e.starts_at}–${e.ends_at}` : e.starts_at ?? e.ends_at].filter(Boolean).join(' · ')}
                    {e.tag && <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[10px] uppercase tracking-wide text-gray-500 ring-1 ring-inset ring-gray-200">{e.tag}</span>}
                  </p>
                  <p className="text-sm font-medium text-gray-900">{e.title}</p>
                  {e.location && <p className="text-xs text-gray-500">{e.location}</p>}
                  {e.description && <p className="line-clamp-2 text-xs text-gray-600">{e.description}</p>}
                </div>
                <button type="button" className={btn} disabled={busy !== null} onClick={() => { setEditingEvent(e.id); setAddingEvent(false) }}>{t('edit')}</button>
                {menu(<button type="button" className="rounded-lg px-2 py-1 text-xs text-red-700 hover:bg-red-50" disabled={busy !== null} onClick={() => dropEvent(e)}>{t('deleteEvent')}</button>, t('more'))}
              </div>
            ),
          )}
          {addingEvent ? (
            <EventForm initial={null} defaultDate={eventDate} busy={busy === 'event'} onSave={(d) => saveEvent(null, d)} onCancel={() => setAddingEvent(false)} />
          ) : (
            <button type="button" className={btn} disabled={busy !== null || events.length >= MAX_EVENTS} onClick={() => { setAddingEvent(true); setEditingEvent(null) }}>+ {t('addEventBtn')}</button>
          )}
        </div>
      </div>
    ),
    schedule: (
      <div key="schedule" className={row}>
        {secHeader('schedule', t('weddingDaySchedule'), shownSwitch(showSchedule, (v) => toggle('show_schedule', v), t('showOnPage')), undefined, scheduleDirty, 'schedule')}
        <div className={body('schedule')}>
          <label className="block text-xs text-gray-600">
            {t('scheduleTitle')}
            <input value={scheduleTitle} onChange={(e) => setScheduleTitle(e.target.value)} maxLength={60} placeholder={t('scheduleTitlePlaceholder')} className={input + ' mt-1 block w-full'} />
          </label>
          <div className="space-y-1">
            <label className="block text-xs text-gray-600" htmlFor="rsvp-schedule">{t('scheduleBeforeDay')}</label>
            <p className="text-[11px] text-gray-500">
              {t('scheduleBeforeDayHelp')}{' '}
              <button type="button" onClick={() => onGoTab('day')} className="text-brand-700 hover:underline">{t('goToOnTheDay')} →</button>
            </p>
            <textarea id="rsvp-schedule" value={schedule} onChange={(e) => setSchedule(e.target.value)} maxLength={1000} rows={6} className={input + ' block w-full'} />
          </div>
          <label className="block text-xs text-gray-600">
            {t('mapLink')}
            <input value={mapUrl} onChange={(e) => setMapUrl(e.target.value)} maxLength={500} placeholder="https://maps.app.goo.gl/…" className={input + ' mt-1 block w-full'} />
          </label>
          <button type="button" onClick={saveSchedule} disabled={!scheduleDirty || busy !== null} className={btnPrimary}>{busy === 'schedule' ? tg('saving') : t('saveSchedule')}</button>
        </div>
      </div>
    ),
    area: (
      <div key="area" className={row}>
        {secHeader('area', t('gettingThere'), shownSwitch(showArea, (v) => toggle('show_area', v), t('showOnPage')), undefined, areaDirty, 'area')}
        <div className={body('area')}>
          <label className="block text-xs text-gray-600">
            {t('areaText')}
            <textarea value={areaText} onChange={(e) => setAreaText(e.target.value)} maxLength={2000} rows={5} className={input + ' mt-1 block w-full'} />
          </label>
          <button type="button" onClick={saveArea} disabled={!areaDirty || busy !== null} className={btnPrimary}>{busy === 'area' ? tg('saving') : t('saveText')}</button>

          <div className="space-y-2 border-t border-gray-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-medium text-gray-700">{t('photosCount', { count: photos.length, max: MAX_AREA_PHOTOS })}</p>
              <FilePick label={`+ ${t('addAPhoto')}`} disabled={busy !== null || photos.length >= MAX_AREA_PHOTOS} onFile={pickAreaPhoto} />
              {busy === 'photo' && <span className="text-xs text-gray-500">{t('uploading')}</span>}
            </div>
            {photos.length > 0 && (
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {photos.map((p) => (
                  <li key={p.id} className="space-y-1">
                    <div className="relative">
                      <Thumb url={urls[p.path]} alt={p.caption ?? t('areaPhoto')} className="aspect-[4/3] w-full rounded-lg" />
                      <button type="button" aria-label={t('removePhoto')} title={t('removePhoto')} disabled={busy !== null} onClick={() => dropPhoto(p)} className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-sm leading-none text-gray-600 shadow hover:text-red-600">×</button>
                    </div>
                    <input
                      defaultValue={p.caption ?? ''}
                      maxLength={120}
                      placeholder={t('captionOptional')}
                      aria-label={t('photoCaption')}
                      onBlur={(e) => saveCaption(p, e.target.value)}
                      className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-[11px] text-gray-700 placeholder:text-gray-400 hover:border-gray-200 focus:border-brand-400 focus:bg-white focus:outline-none"
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    ),
    hotels: (
      <div key="hotels" className="space-y-2">
        <div className={row}>
          {secHeader('hotels', t('hotelsCount', { count: hotels.length, max: MAX_HOTELS }), shownSwitch(showHotels, (v) => toggle('show_hotels', v), t('showOnPage')), t('hotelsHelp'), hotelsOpen, 'hotels')}
          <div className={body('hotels')}>
            {hotels.map((h) =>
              editingHotel === h.id ? (
                <HotelForm key={h.id} initial={h} busy={busy === 'hotel'} onSave={(d) => saveHotel(h.id, d)} onCancel={() => setEditingHotel(null)} />
              ) : (
                <div key={h.id} className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/60 p-2">
                  {h.image_path ? <Thumb url={urls[h.image_path]} alt={h.name} className="h-12 w-16 shrink-0 rounded-lg" /> : <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-[10px] text-gray-400">{t('noPhoto')}</span>}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-900">{h.name}</p>
                    <p className="truncate text-xs text-gray-500">{[h.address, h.booking_note ? t('bookingLine', { note: h.booking_note }) : null].filter(Boolean).join(' · ')}</p>
                    {showMap && <p className={`text-[11px] ${h.lat != null ? 'text-emerald-700' : 'text-amber-700'}`}>{h.lat != null ? t('mapHotelFound') : t('mapHotelMissing')}</p>}
                  </div>
                  <button type="button" className={btn} disabled={busy !== null} onClick={() => { setEditingHotel(h.id); setAddingHotel(false) }}>{t('edit')}</button>
                  {menu(
                    <>
                      <FilePick label={h.image_path ? t('replacePhoto') : t('addPhoto')} disabled={busy !== null} onFile={(f) => pickHotelImage(h, f)} />
                      {h.image_path && <button type="button" className="rounded-lg px-2 py-1 text-xs text-gray-700 hover:bg-gray-50" disabled={busy !== null} onClick={() => dropHotelImage(h)}>{t('removePhoto')}</button>}
                      <button type="button" className="rounded-lg px-2 py-1 text-xs text-red-700 hover:bg-red-50" disabled={busy !== null} onClick={() => dropHotel(h)}>{t('deleteHotel')}</button>
                    </>,
                    t('more'),
                  )}
                </div>
              ),
            )}
            {addingHotel ? (
              <HotelForm initial={null} busy={busy === 'hotel'} onSave={(d) => saveHotel(null, d)} onCancel={() => setAddingHotel(false)} />
            ) : (
              <button type="button" className={btn} disabled={busy !== null || hotels.length >= MAX_HOTELS} onClick={() => { setAddingHotel(true); setEditingHotel(null) }}>+ {t('addHotelBtn')}</button>
            )}
          </div>
        </div>

        {/* The map is shown inside the hotels block on the guest page, so it moves with it. */}
        <div className={row + ' ml-4'}>
          {secHeader('map', t('mapSection'), shownSwitch(showMap, toggleMap, t('mapShow')), t('mapHelp'), mapAddressDirty)}
          <div className={body('map')}>
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-0 flex-1 text-xs text-gray-600">
                {t('mapVenueAddress')}
                <input value={mapAddress} onChange={(e) => setMapAddress(e.target.value)} maxLength={200} className={input + ' mt-1 block w-full'} />
              </label>
              <button type="button" onClick={saveMapAddress} disabled={!mapAddressDirty || busy !== null} className={btnPrimary}>{busy === 'map-address' ? t('mapLookingUp') : t('mapFindVenue')}</button>
            </div>
            <p className="text-xs text-gray-500">{t('mapVenueAddressHelp')}</p>
            {(cfg?.map_url || cfg?.map_address) && (
              <p className={`text-xs ${cfg?.map_lat != null ? 'text-emerald-700' : 'text-amber-700'}`}>{cfg?.map_lat != null ? t('mapVenueFound') : t('mapVenueMissing')}</p>
            )}
          </div>
        </div>
      </div>
    ),
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-gray-500" title={t('sectionsIntro')}>{t('pageIntro')}</p>
        <span className="flex-1" />
        {!cfg && <span className="text-xs text-gray-500">{t('saveToPreview')}</span>}
        <button type="button" className={btn} title={t('translateIntro')} disabled={busy !== null || translating} onClick={translateNow}>{translating ? t('translating') : t('translateNow')}</button>
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      {notice && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">{notice}</p>}

      {/* Always at the top of the guest page: cover photo, names, welcome note. */}
      <div className={row + ' space-y-3'}>
        <p className="text-[11px] font-medium uppercase tracking-wide text-gray-500">{t('topOfPage')}</p>
        <div className="flex flex-wrap items-center gap-3" title={t('coverHelp')}>
          {cfg?.cover_path ? <Thumb url={urls[cfg.cover_path]} alt={t('coverPhoto')} className="h-14 w-24 rounded-lg" /> : <span className="flex h-14 w-24 items-center justify-center rounded-lg bg-gray-100 text-[10px] text-gray-400">{t('noPhoto')}</span>}
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-900">{t('coverPhoto')}</p>
            <div className="flex flex-wrap items-center gap-2">
              <FilePick label={cfg?.cover_path ? t('replacePhoto') : t('addAPhoto')} disabled={busy !== null} onFile={pickCover} />
              {cfg?.cover_path && <button type="button" className="text-xs text-gray-400 hover:text-red-600" disabled={busy !== null} onClick={dropCover}>{t('remove')}</button>}
              {busy === 'cover' && <span className="text-xs text-gray-500">{t('working')}</span>}
            </div>
          </div>
        </div>
        {cfg?.cover_path && urls[cfg.cover_path] && (
          <details className="text-xs text-gray-600">
            <summary className="cursor-pointer select-none font-medium text-gray-700">{t('adjustCover')}</summary>
            <div className="mt-2">
              <CoverEditor
                key={cfg.cover_path}
                url={urls[cfg.cover_path]}
                saved={viewOf(cfg)}
                savedPhone={mobileViewOf(cfg)}
                lang={cfg.default_lang}
                coupleNames={coupleNames}
                venueName={venueName}
                eventDate={eventDate}
                disabled={busy !== null}
                onSave={saveCoverView}
              />
            </div>
          </details>
        )}
        <div className="space-y-1.5 border-t border-gray-100 pt-3">
          <label className="flex items-center gap-2 text-xs text-gray-600" htmlFor="rsvp-welcome">
            {t('welcomeNote')}
            {welcomeDirty && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-200">{tg('unsavedShort')}</span>}
          </label>
          <textarea id="rsvp-welcome" value={welcome} onChange={(e) => onWelcome(e.target.value)} maxLength={500} rows={2} className={input + ' block w-full'} />
          <button type="button" onClick={() => run('welcome', onSaveWelcome)} disabled={!welcomeDirty || busy !== null} className={btnPrimary}>{busy === 'welcome' ? tg('saving') : t('saveWelcome')}</button>
        </div>
      </div>

      {/* The blocks below the top, in the order guests see them. */}
      <div className="space-y-2">
        <p className="text-[11px] font-medium uppercase tracking-wide text-gray-500">{t('blocksInOrder')}</p>
        {order.map((k) => blocks[k])}
      </div>
    </div>
  )
}

function HotelForm({ initial, busy, onSave, onCancel }: { initial: DbRsvpHotel | null; busy: boolean; onSave: (d: Omit<HotelInput, 'lat' | 'lng'>) => void; onCancel: () => void }) {
  const t = useTranslations('Rsvp')
  const tg = useTranslations('Guests')
  const [name, setName] = useState(initial?.name ?? '')
  const [address, setAddress] = useState(initial?.address ?? '')
  const [url, setUrl] = useState(initial?.url ?? '')
  const [mapsLink, setMapsLink] = useState(initial?.maps_url ?? '')
  const [booking, setBooking] = useState(initial?.booking_note ?? '')
  const [desc, setDesc] = useState(initial?.description ?? '')
  const [err, setErr] = useState<string | null>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setErr(t('hotelNeedsName'))
    const link = normalizeWebUrl(url, tg)
    if (!link.ok) return setErr(t('websiteError', { error: link.error }))
    const maps = normalizeWebUrl(mapsLink, tg)
    if (!maps.ok) return setErr(t('mapsLinkError', { error: maps.error }))
    setErr(null)
    onSave({ name: name.trim(), address: address.trim() || null, url: link.url, booking_note: booking.trim() || null, description: desc.trim() || null, maps_url: maps.url })
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-gray-300 bg-gray-50 p-3">
      {err && <p className="text-xs text-red-700" role="alert">{err}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs text-gray-600">{t('hotelName')}<input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} className={input + ' mt-1 block w-full'} /></label>
        <label className="block text-xs text-gray-600">{t('hotelAddress')}<input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} className={input + ' mt-1 block w-full'} /></label>
        <label className="block text-xs text-gray-600">{t('hotelWebsite')}<input value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} placeholder="www.hotel.com" className={input + ' mt-1 block w-full'} /></label>
        <label className="block text-xs text-gray-600">{t('hotelMapsUrl')}<input value={mapsLink} onChange={(e) => setMapsLink(e.target.value)} maxLength={500} placeholder="https://maps.app.goo.gl/…" className={input + ' mt-1 block w-full'} /></label>
        <label className="block text-xs text-gray-600">{t('hotelBooking')}<input value={booking} onChange={(e) => setBooking(e.target.value)} maxLength={300} className={input + ' mt-1 block w-full'} /></label>
      </div>
      <label className="block text-xs text-gray-600">{t('hotelDescription')}<textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} rows={2} className={input + ' mt-1 block w-full'} /></label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? tg('saving') : initial ? t('saveHotel') : t('addHotel')}</button>
        <button type="button" onClick={onCancel} className={btn}>{tg('cancel')}</button>
      </div>
      {!initial && <p className="text-xs text-gray-500">{t('hotelPhotoLater')}</p>}
    </form>
  )
}

function EventForm({ initial, defaultDate, busy, onSave, onCancel }: { initial: DbRsvpEvent | null; defaultDate: string | null; busy: boolean; onSave: (d: EventInput) => void; onCancel: () => void }) {
  const t = useTranslations('Rsvp')
  const tg = useTranslations('Guests')
  const [date, setDate] = useState(initial ? initial.event_date ?? '' : defaultDate ?? '')
  const [from, setFrom] = useState(initial?.starts_at ?? '')
  const [to, setTo] = useState(initial?.ends_at ?? '')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [location, setLocation] = useState(initial?.location ?? '')
  const [desc, setDesc] = useState(initial?.description ?? '')
  const [tag, setTag] = useState(initial?.tag ?? '')
  const [err, setErr] = useState<string | null>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return setErr(t('eventNeedsTitle'))
    // An end time earlier than the start is fine: the event runs past midnight into the next morning.
    setErr(null)
    onSave({ event_date: date || null, starts_at: from || null, ends_at: to || null, title: title.trim(), location: location.trim() || null, description: desc.trim() || null, tag: tag.trim() || null })
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-gray-300 bg-gray-50 p-3">
      {err && <p className="text-xs text-red-700" role="alert">{err}</p>}
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="block text-xs text-gray-600">{t('eventDate')}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input + ' mt-1 block w-full'} /></label>
        <label className="block text-xs text-gray-600">{t('eventFrom')}<input type="time" value={from} onChange={(e) => setFrom(e.target.value)} className={input + ' mt-1 block w-full'} /></label>
        <label className="block text-xs text-gray-600">{t('eventTo')}<input type="time" value={to} onChange={(e) => setTo(e.target.value)} className={input + ' mt-1 block w-full'} /></label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block text-xs text-gray-600">{t('eventTitle')}<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={input + ' mt-1 block w-full'} /></label>
        <label className="block text-xs text-gray-600">{t('eventLocation')}<input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={120} className={input + ' mt-1 block w-full'} /></label>
      </div>
      <label className="block text-xs text-gray-600">{t('eventDescription')}<textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={400} rows={2} className={input + ' mt-1 block w-full'} /></label>
      <label className="block text-xs text-gray-600">{t('eventTag')}<input value={tag} onChange={(e) => setTag(e.target.value)} maxLength={60} className={input + ' mt-1 block w-full'} /></label>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? tg('saving') : initial ? t('saveEvent') : t('addEvent')}</button>
        <button type="button" onClick={onCancel} className={btn}>{tg('cancel')}</button>
      </div>
    </form>
  )
}
