'use client'

import { LANGS, LANG_NAME, type Lang } from '@/lib/rsvpText'
import { moveSection, normalizeSectionOrder, type RsvpItem, type RsvpSectionKey } from '@/lib/rsvpSections'
import { Fragment, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { DbGuest, DbProjectDay, DbProjectRsvp, DbRsvpDay, DbRsvpEvent, DbRsvpHotel, DbRsvpPhoto, DbTimetableBlock } from '@/types/db'
import RsvpDaysEditor from './RsvpDaysEditor'
import Link from 'next/link'
import DayOfItemsEditor from './DayOfItemsEditor'
import { regenerateRsvpToken, saveRsvpSettings, translateRsvpText } from '@/lib/supabase/rsvpQueries'
import { madridToday, rsvpPath, rsvpSummary } from '@/lib/rsvp'
import RsvpContentEditor from './RsvpContentEditor'
import { errMsg } from '@/lib/errMsg'

const input = 'rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm text-gray-900'
const btn = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const toggleCls = (on: boolean) => `rounded-full border px-3 py-1 text-xs ${on ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`

/** An on/off setting with a one-line explanation under its label. */
function SettingSwitch({ on, onChange, label, help }: { on: boolean; onChange: (v: boolean) => void; label: string; help: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-start gap-3 rounded-xl px-1 py-2 text-left hover:bg-gray-50">
      <span className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${on ? 'bg-brand-600' : 'bg-gray-300'}`} aria-hidden>
        <span className={`absolute h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm text-gray-900">{label}</span>
        <span className="block text-xs text-gray-500">{help}</span>
      </span>
    </button>
  )
}

type Props = {
  projectId: string
  /** Site origin (https://host), worked out on the server so the link is the real public one. */
  origin: string
  initial: DbProjectRsvp | null
  guests: DbGuest[]
  teamId: string
  initialPhotos: DbRsvpPhoto[]
  initialHotels: DbRsvpHotel[]
  initialEvents: DbRsvpEvent[]
  eventDate: string | null
  /** Signed URLs (path → URL) for the page's saved images. */
  initialUrls: Record<string, string>
  /** Whether the team has a contact email for guests' data requests (Settings). */
  hasContactEmail: boolean
  /** For the cover preview: the couple's names and the venue, as the guest page shows them. */
  coupleNames: string | null
  venueName: string | null
  /** Migration 071: timetable days and blocks, for "On the day". */
  days: DbProjectDay[]
  blocks: DbTimetableBlock[]
  timezone: string
  /** Migration 107: the events guests answer for. */
  rsvpDays: DbRsvpDay[]
  readOnly: boolean
  /** Told whenever anything on these tabs is typed but not saved yet (settings bar or a Page section). */
  onDirty?: (dirty: boolean) => void
}

/** The project's RSVP link: on/off, deadline, welcome text, who guests may add or answer for, and the counts. */
export default function RsvpPanel({ projectId, origin, initial, guests, teamId, initialPhotos, initialHotels, initialEvents, eventDate, initialUrls, hasContactEmail, coupleNames, venueName, days, blocks: initialBlocks, timezone, rsvpDays, readOnly, onDirty }: Props) {
  const t = useTranslations('Rsvp')
  const td = useTranslations('DayOf')
  const [dayOfMode, setDayOfMode] = useState<'off' | 'wedding' | 'all'>(initial?.day_of_mode ?? 'wedding')
  const [seatOn, setSeatOn] = useState(!!initial?.seat_finder_from)
  const [seatTime, setSeatTime] = useState(initial?.seat_finder_from?.slice(0, 5) ?? '20:00')
  const seatFrom = seatOn && seatTime ? seatTime : ''
  const [blocks, setBlocks] = useState<DbTimetableBlock[]>(initialBlocks)
  const [item, setItem] = useState<RsvpItem>('top')
  const [secDirty, setSecDirty] = useState<Partial<Record<RsvpItem, boolean>>>({})
  const tg = useTranslations('Guests')
  const [cfg, setCfg] = useState<DbProjectRsvp | null>(initial)
  const [enabled, setEnabled] = useState(initial?.enabled ?? false)
  const [deadline, setDeadline] = useState(initial?.deadline ?? '')
  const [welcome, setWelcome] = useState(initial?.welcome_message ?? '')
  const [plusOne, setPlusOne] = useState(initial?.allow_plus_one ?? true)
  const [answerOthers, setAnswerOthers] = useState(initial?.allow_answer_for_others ?? true)
  const [ageBands, setAgeBands] = useState<('baby' | 'child' | 'teen')[]>(initial?.age_bands ?? ['baby', 'child', 'teen'])
  const [companionNote, setCompanionNote] = useState(initial?.companion_note ?? '')
  const [defaultLang, setDefaultLang] = useState<Lang>(initial?.default_lang ?? 'en')
  const [order, setOrder] = useState<RsvpSectionKey[]>(normalizeSectionOrder(initial?.section_order))
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [confirmNew, setConfirmNew] = useState(false)

  const sum = rsvpSummary(guests)
  const dirty =
    enabled !== (cfg?.enabled ?? false) ||
    (deadline || null) !== (cfg?.deadline ?? null) ||
    plusOne !== (cfg?.allow_plus_one ?? true) ||
    answerOthers !== (cfg?.allow_answer_for_others ?? true) ||
    [...ageBands].sort().join() !== [...(cfg?.age_bands ?? ['baby', 'child', 'teen'])].sort().join() ||
    (companionNote.trim() || null) !== (cfg?.companion_note ?? null) ||
    defaultLang !== (cfg?.default_lang ?? 'en') ||
    dayOfMode !== (cfg?.day_of_mode ?? 'wedding') ||
    (seatFrom || null) !== (cfg?.seat_finder_from?.slice(0, 5) ?? null)
  const [contentDirty, setContentDirty] = useState(false)
  useEffect(() => {
    onDirty?.(dirty || contentDirty)
  }, [dirty, contentDirty, onDirty])
  const url = cfg ? `${origin}${rsvpPath(cfg.token)}` : ''
  const deadlinePassed = !!cfg?.deadline && madridToday() > cfg.deadline

  const run = async (key: string, fn: () => Promise<void>) => {
    setError(null)
    setBusy(key)
    try {
      await fn()
    } catch (e) {
      setError(errMsg(e, tg('somethingWrong')))
    } finally {
      setBusy(null)
    }
  }

  const save = () =>
    run('save', async () => {
      // The welcome note and the section order are saved on the Page tab; the bar keeps their saved values.
      const saved = await saveRsvpSettings(projectId, { enabled, deadline: deadline || null, welcome_message: cfg?.welcome_message ?? null, allow_plus_one: plusOne, allow_answer_for_others: answerOthers, age_bands: ageBands, companion_note: companionNote, default_lang: defaultLang, section_order: normalizeSectionOrder(cfg?.section_order), day_of_mode: dayOfMode, seat_finder_from: seatFrom || null })
      setCfg(saved)
      const tr = await translateRsvpText(projectId)
      if (tr !== 'ok') setError(tr === 'not_configured' ? t('translateNotConfigured') : t('translateFailed'))
    })

  /** Saves one or two settings from the Page tab straight away; everything else keeps its saved value. */
  const savePageSetting = async (patch: { welcome_message?: string | null; section_order?: RsvpSectionKey[] }) => {
    const saved = await saveRsvpSettings(projectId, {
      enabled: cfg?.enabled ?? false,
      deadline: cfg?.deadline ?? null,
      welcome_message: cfg?.welcome_message ?? null,
      allow_plus_one: cfg?.allow_plus_one ?? true,
      allow_answer_for_others: cfg?.allow_answer_for_others ?? true,
      age_bands: cfg?.age_bands ?? ['baby', 'child', 'teen'],
      companion_note: cfg?.companion_note ?? null,
      default_lang: cfg?.default_lang ?? 'en',
      section_order: normalizeSectionOrder(cfg?.section_order),
      day_of_mode: cfg?.day_of_mode ?? 'wedding',
      seat_finder_from: cfg?.seat_finder_from?.slice(0, 5) ?? null,
      ...patch,
    })
    setCfg(saved)
    if (patch.section_order) setOrder(normalizeSectionOrder(saved.section_order))
    if ('welcome_message' in patch) {
      setWelcome(saved.welcome_message ?? '')
      const tr = await translateRsvpText(projectId)
      if (tr !== 'ok') setError(tr === 'not_configured' ? t('translateNotConfigured') : t('translateFailed'))
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError(t('couldNotCopy'))
    }
  }

  const newLink = () =>
    run('token', async () => {
      setCfg(await regenerateRsvpToken(projectId))
      setConfirmNew(false)
    })

  const status = !cfg?.enabled ? 'off' : deadlinePassed ? 'closed' : 'open'
  const shown: Record<RsvpSectionKey | 'map', boolean> = {
    form: true,
    details: cfg?.show_details ?? true,
    schedule: cfg?.show_schedule ?? true,
    area: cfg?.show_area ?? true,
    hotels: cfg?.show_hotels ?? true,
    map: cfg?.show_map ?? false,
  }
  const labelOf = (k: RsvpItem) =>
    k === 'top' ? t('outlineTop') : k === 'day' ? t('outlineDayOf') : k === 'map' ? t('mapSection') : tg(`section_${k}`)
  const answersDirty =
    plusOne !== (cfg?.allow_plus_one ?? true) ||
    answerOthers !== (cfg?.allow_answer_for_others ?? true) ||
    [...ageBands].sort().join() !== [...(cfg?.age_bands ?? ['baby', 'child', 'teen'])].sort().join() ||
    (companionNote.trim() || null) !== (cfg?.companion_note ?? null)
  const dayDirty = dayOfMode !== (cfg?.day_of_mode ?? 'wedding') || (seatFrom || null) !== (cfg?.seat_finder_from?.slice(0, 5) ?? null)
  const dirtyOf = (k: RsvpItem) => (k === 'form' ? answersDirty : k === 'day' ? dayDirty : !!secDirty[k])

  const move = (k: RsvpSectionKey, dir: -1 | 1) => run('order', () => savePageSetting({ section_order: moveSection(order, k, dir) }))

  /** One line of the outline: pick it to edit it; page blocks also move up and down here (saved at once). */
  const outlineRow = (k: RsvpItem, opts: { movable?: boolean; sub?: boolean } = {}) => {
    const on = item === k
    const i = opts.movable ? order.indexOf(k as RsvpSectionKey) : -1
    const hidden = k !== 'top' && k !== 'day' && !shown[k as RsvpSectionKey | 'map']
    return (
      <li key={k} className="group flex items-center gap-1">
        <button
          type="button"
          onClick={() => setItem(k)}
          aria-current={on ? 'true' : undefined}
          className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors ${opts.sub ? 'ml-4' : ''} ${on ? 'bg-brand-50 font-medium text-brand-800' : 'text-gray-700 hover:bg-gray-50'}`}
        >
          <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${hidden ? 'bg-gray-300' : 'bg-emerald-500'}`} />
          <span className={`truncate ${hidden ? 'text-gray-400 line-through decoration-gray-300' : ''}`}>{labelOf(k)}</span>
          {dirtyOf(k) && <span aria-label={tg('unsavedShort')} className="ml-auto h-2 w-2 shrink-0 rounded-full bg-amber-400" />}
        </button>
        {opts.movable && !readOnly && (
          <span className={`flex shrink-0 ${on ? '' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'}`}>
            <button type="button" aria-label={t('moveUp', { name: labelOf(k) })} disabled={busy !== null || i <= 0} onClick={() => move(k as RsvpSectionKey, -1)} className="rounded px-1 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-25">↑</button>
            <button type="button" aria-label={t('moveDown', { name: labelOf(k) })} disabled={busy !== null || i < 0 || i >= order.length - 1} onClick={() => move(k as RsvpSectionKey, 1)} className="rounded px-1 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-25">↓</button>
          </span>
        )}
      </li>
    )
  }

  const card = 'rounded-2xl border border-gray-200 bg-white p-5 shadow-sm'
  const heading = (title: string, help?: string) => (
    <div className="mb-4 space-y-1 border-b border-gray-100 pb-3">
      <h3 className="font-serif text-xl font-semibold text-gray-900">{title}</h3>
      {help && <p className="text-xs text-gray-500">{help}</p>}
    </div>
  )

  return (
    <div className="space-y-4">
      {/* The link: status, copy, preview, and the three settings that decide whether answers come in. */}
      <section className={card}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 className="font-serif text-xl font-semibold text-gray-900">{t('linkTitle')}</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${status === 'open' ? 'bg-emerald-50 text-emerald-800' : status === 'closed' ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>
            {status === 'open' ? t('open') : status === 'closed' ? t('deadlinePassed') : t('off')}
          </span>
          {sum.needsReview > 0 && (
            <Link href={`/planner/projects/${projectId}/guests`} className="text-xs text-blue-700 hover:underline">{t('toReviewCount', { count: sum.needsReview }).replace(/^\s*·\s*/, '')}</Link>
          )}
        </div>

        {cfg && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className={input + ' min-w-0 flex-1 font-mono text-xs'} aria-label={t('linkAria')} />
            <button type="button" onClick={copy} className={btn}>{copied ? t('copied') : t('copy')}</button>
            <a href={`${url}?preview=1`} target="_blank" rel="noopener noreferrer" className={btn}>{t('previewShort')} ↗</a>
            {!confirmNew && <button type="button" onClick={() => setConfirmNew(true)} title={t('oneLink')} className="px-1 text-[11px] text-gray-400 underline hover:text-gray-700">{t('createNewLinkDots')}</button>}
          </div>
        )}
        {confirmNew && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
            <span>{t('newLinkWarning')}</span>
            <button type="button" onClick={newLink} disabled={busy !== null} className={btn}>{busy === 'token' ? t('creating') : t('createNewLink')}</button>
            <button type="button" onClick={() => setConfirmNew(false)} className={btn}>{t('cancel')}</button>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-gray-100 pt-3">
          <div className="min-w-[16rem] flex-1">
            <SettingSwitch on={enabled} onChange={setEnabled} label={t('acceptAnswers')} help={t('acceptAnswersHelp')} />
          </div>
          <label className="text-xs text-gray-600">
            {t('answerBy')}
            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={input + ' mt-1 block'} />
          </label>
          <label className="text-xs text-gray-600" title={t('canSwitchLanguage')}>
            {t('pageLanguage')}
            <select value={defaultLang} onChange={(e) => setDefaultLang(e.target.value as Lang)} className={input + ' mt-1 block'}>
              {LANGS.map((l) => (
                <option key={l} value={l}>{LANG_NAME[l]}</option>
              ))}
            </select>
          </label>
        </div>

        {error && <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        {!hasContactEmail && <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{t('noContactEmail')}</p>}
      </section>

      <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)] lg:items-start">
        {/* The guest page as an outline, in the order guests see it. */}
        <nav aria-label={t('pageTitle')} className="rounded-2xl border border-gray-200 bg-white p-3 shadow-sm lg:sticky lg:top-4">
          <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('outlineGuestPage')}</p>
          <ul className="space-y-0.5">
            {outlineRow('top')}
            {order.map((k) => (
              <Fragment key={k}>
                {outlineRow(k, { movable: true })}
                {k === 'hotels' && outlineRow('map', { sub: true })}
              </Fragment>
            ))}
          </ul>
          <p className="mt-3 px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('outlineEventDays')}</p>
          <ul>{outlineRow('day')}</ul>
        </nav>

        <div className="min-w-0 space-y-3">
          {item === 'form' && (
            <section className={card}>
              {heading(t('answerFormTitle'), t('answerFormHelp'))}
              <div className="mb-4 border-b border-gray-100 pb-4">
                <RsvpDaysEditor projectId={projectId} initial={rsvpDays} readOnly={readOnly} />
              </div>
              <div className="divide-y divide-gray-100">
                <SettingSwitch on={answerOthers} onChange={setAnswerOthers} label={t('allowAnswerForOthers')} help={t('allowAnswerForOthersHelp')} />
                <SettingSwitch on={plusOne} onChange={setPlusOne} label={t('allowPlusOne')} help={t('allowPlusOneHelp')} />
              </div>
              <div className="mt-4 space-y-3 border-t border-gray-100 pt-4">
                <p className="text-sm font-medium text-gray-900">{t('childrenCompanions')}</p>
                <fieldset className="flex flex-wrap items-center gap-2">
                  <legend className="mb-1 text-xs text-gray-600" title={t('ageBandsHelp')}>{t('ageBandsLabel')}</legend>
                  {(['baby', 'child', 'teen'] as const).map((b) => {
                    const on = ageBands.includes(b)
                    return (
                      <button key={b} type="button" aria-pressed={on} onClick={() => setAgeBands(on ? ageBands.filter((x) => x !== b) : [...ageBands, b])} className={toggleCls(on)}>
                        {on && '✓ '}{t(`ageBand_${b}`)}
                      </button>
                    )
                  })}
                </fieldset>
                <label className="block text-xs text-gray-600" title={t('companionNoteHelp')}>
                  {t('companionNoteLabel')}
                  <textarea value={companionNote} onChange={(e) => setCompanionNote(e.target.value)} maxLength={500} rows={2} placeholder={t('companionNotePlaceholder')} className={input + ' mt-1 block w-full'} />
                </label>
              </div>
            </section>
          )}

          {item === 'day' && (
            <section className={card}>
              {heading(td('sectionTitle'), t('dayOfHelp'))}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  {(['wedding', 'all', 'off'] as const).map((m) => (
                    <button key={m} type="button" aria-pressed={dayOfMode === m} onClick={() => setDayOfMode(m)} className={toggleCls(dayOfMode === m)}>
                      {dayOfMode === m && '✓ '}{td(`mode_${m}`)}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-gray-400">{td('modeHelp', { tz: timezone })}</p>
                {dayOfMode !== 'off' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" role="switch" aria-checked={seatOn} onClick={() => setSeatOn(!seatOn)} className={toggleCls(seatOn)} title={seatOn && seatTime ? td('seatFinderHelp', { time: seatTime }) : td('seatFinderOffHelp')}>
                      {seatOn && '✓ '}{td('seatFinderToggle')}
                    </button>
                    {seatOn && (
                      <label className="flex items-center gap-2 text-xs text-gray-600">
                        {td('seatFinderFrom')}
                        <input type="time" value={seatTime} onChange={(e) => setSeatTime(e.target.value)} className={input} />
                      </label>
                    )}
                  </div>
                )}
                {dayOfMode !== 'off' && (
                  <div className="border-t border-gray-100 pt-4">
                    <p className="text-sm font-medium text-gray-900">
                      {td('itemsTitle')} <span className="font-normal text-gray-400">· {td('itemsCount', { count: blocks.filter((b) => b.guest_visible).length })}</span>
                    </p>
                    <p className="mb-2 mt-1 text-[11px] text-gray-500">{td('itemsHelp')}</p>
                    <DayOfItemsEditor projectId={projectId} days={days} blocks={blocks} onBlocks={setBlocks} readOnly={readOnly} />
                  </div>
                )}
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                  <Link href={`/planner/projects/${projectId}/live`} className="text-brand-700 underline underline-offset-2 hover:text-brand-900">{td('openLive')}</Link>
                  {cfg && eventDate && (
                    <a href={`${rsvpPath(cfg.token)}?preview=1&at=${eventDate}T16:00`} target="_blank" rel="noopener noreferrer" className="text-brand-700 underline underline-offset-2 hover:text-brand-900">
                      {td('previewDay')} ↗
                    </a>
                  )}
                </p>
              </div>
            </section>
          )}

          <RsvpContentEditor
            projectId={projectId}
            teamId={teamId}
            origin={origin}
            cfg={cfg}
            onCfg={setCfg}
            onDirty={setContentDirty}
            onSectionDirty={setSecDirty}
            welcome={welcome}
            onWelcome={setWelcome}
            onSaveWelcome={() => savePageSetting({ welcome_message: welcome.trim() || null })}
            selected={item}
            onGoTab={setItem}
            initialPhotos={initialPhotos}
            initialHotels={initialHotels}
            initialEvents={initialEvents}
            eventDate={eventDate}
            initialUrls={initialUrls}
            coupleNames={coupleNames}
            venueName={venueName}
          />
        </div>
      </div>

      {/* Link, answer-form and day-of settings save together; the bar shows only when one of them changed. */}
      {dirty && (
        <div className="sticky bottom-3 z-10 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-full border border-amber-200 bg-amber-50/95 px-4 py-2 shadow-sm backdrop-blur">
          <span className="text-xs text-amber-800">{t('unsaved')}</span>
          <span className="flex-1" />
          <button type="button" onClick={save} disabled={busy !== null} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{busy === 'save' ? t('saving') : t('save')}</button>
        </div>
      )}
    </div>
  )
}
