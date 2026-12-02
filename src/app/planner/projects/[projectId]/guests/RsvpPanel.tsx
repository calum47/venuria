'use client'

import { LANGS, LANG_NAME, type Lang } from '@/lib/rsvpText'
import { moveSection, normalizeSectionOrder, type RsvpSectionKey } from '@/lib/rsvpSections'
import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import type { DbGuest, DbProjectDay, DbProjectRsvp, DbRsvpEvent, DbRsvpHotel, DbRsvpPhoto, DbTimetableBlock } from '@/types/db'
import Link from 'next/link'
import DayOfItemsEditor from './DayOfItemsEditor'
import { regenerateRsvpToken, saveRsvpSettings, translateRsvpText } from '@/lib/supabase/rsvpQueries'
import { madridToday, rsvpPath, rsvpSummary } from '@/lib/rsvp'
import RsvpContentEditor from './RsvpContentEditor'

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

function errMsg(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : fallback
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
  readOnly: boolean
  /** Told whenever anything on these tabs is typed but not saved yet (settings bar or a Page section). */
  onDirty?: (dirty: boolean) => void
}

/** The project's RSVP link: on/off, deadline, welcome text, who guests may add or answer for, and the counts. */
export default function RsvpPanel({ projectId, origin, initial, guests, teamId, initialPhotos, initialHotels, initialEvents, eventDate, initialUrls, hasContactEmail, coupleNames, venueName, days, blocks: initialBlocks, timezone, readOnly, onDirty }: Props) {
  const t = useTranslations('Rsvp')
  const td = useTranslations('DayOf')
  const [dayOfMode, setDayOfMode] = useState<'off' | 'wedding' | 'all'>(initial?.day_of_mode ?? 'wedding')
  const [seatOn, setSeatOn] = useState(!!initial?.seat_finder_from)
  const [seatTime, setSeatTime] = useState(initial?.seat_finder_from?.slice(0, 5) ?? '20:00')
  const seatFrom = seatOn && seatTime ? seatTime : ''
  const [blocks, setBlocks] = useState<DbTimetableBlock[]>(initialBlocks)
  const [tab, setTab] = useState<'answers' | 'page' | 'day'>('answers')
  const tg = useTranslations('Guests')
  const tip = useTranslations('Tips')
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
  return (
    <section data-tour="rsvp-panel" className="rounded-2xl border border-gray-200 bg-white">
      {/* The link and whether it takes answers. Counts live on the Guests tab. */}
      <div className="space-y-4 px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-2xl text-gray-900">{t('linkTitle')}</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${status === 'open' ? 'bg-emerald-50 text-emerald-800' : status === 'closed' ? 'bg-amber-50 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>
            {status === 'open' ? t('open') : status === 'closed' ? t('deadlinePassed') : t('off')}
          </span>
          {sum.needsReview > 0 && <span className="text-xs text-blue-700">{t('toReviewCount', { count: sum.needsReview }).replace(/^\s*·\s*/, '')}</span>}
        </div>
          {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

          {!hasContactEmail && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {t('noContactEmail')}
            </p>
          )}

          {cfg && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className={input + ' min-w-0 flex-1 font-mono text-xs'} aria-label={t('linkAria')} />
                <button type="button" onClick={copy} className={btn}>{copied ? t('copied') : t('copy')}</button>
                <a href={`${url}?preview=1`} target="_blank" rel="noopener noreferrer" className={btn}>{t('previewShort')} ↗</a>
              </div>
              <p className="text-[11px] text-gray-400" title={t('matchHelp')}>
                {t('oneLink')}{' '}
                {!confirmNew && <button type="button" onClick={() => setConfirmNew(true)} className="underline hover:text-gray-700">{t('createNewLinkDots')}</button>}
              </p>
              {!cfg.enabled && <p className="text-xs text-amber-700">{t('linkIsOff')}</p>}
              {confirmNew && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                  <span>{t('newLinkWarning')}</span>
                  <button type="button" onClick={newLink} disabled={busy !== null} className={btn}>{busy === 'token' ? t('creating') : t('createNewLink')}</button>
                  <button type="button" onClick={() => setConfirmNew(false)} className={btn}>{t('cancel')}</button>
                </div>
              )}
            </div>
          )}

          {/* Three tabs instead of one long page. */}
          <div className="flex gap-1 border-b border-gray-100" role="tablist" aria-label={t('linkTitle')}>
            {(['answers', 'page', 'day'] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === k ? 'border-brand-600 font-medium text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
              >
                {t(k === 'answers' ? 'tabAnswers' : k === 'page' ? 'tabPage' : 'tabDay')}
              </button>
            ))}
          </div>

          {tab === 'answers' && (
            <div className="space-y-3">
              <div className="divide-y divide-gray-100 rounded-2xl border border-gray-200 px-3">
                <SettingSwitch on={enabled} onChange={setEnabled} label={t('acceptAnswers')} help={t('acceptAnswersHelp')} />
                <SettingSwitch on={answerOthers} onChange={setAnswerOthers} label={t('allowAnswerForOthers')} help={t('allowAnswerForOthersHelp')} />
                <SettingSwitch on={plusOne} onChange={setPlusOne} label={t('allowPlusOne')} help={t('allowPlusOneHelp')} />
              </div>
              <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
                <label className="text-xs text-gray-600">
                  {t('answerBy')}
                  <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={input + ' mt-1 block'} />
                </label>
                <label className="text-xs text-gray-600">
                  <span className="inline-flex items-center gap-1.5">{t('pageLanguage')}<InfoTip text={tip('rsvpLanguage')} /></span>
                  <select value={defaultLang} onChange={(e) => setDefaultLang(e.target.value as Lang)} className={input + ' mt-1 block'}>
                    {LANGS.map((l) => (
                      <option key={l} value={l}>{LANG_NAME[l]}</option>
                    ))}
                  </select>
                </label>
              </div>
              <details className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
                <summary className="cursor-pointer select-none font-medium text-gray-700">
                  {t('childrenCompanions')}{' '}
                  <span className="font-normal text-gray-400">· {ageBands.length > 0 ? ageBands.map((b) => t(`ageBand_${b}`)).join(', ') : t('noAgeQuestion')}</span>
                </summary>
                <div className="mt-2 space-y-2">
                  <fieldset className="flex flex-wrap items-center gap-2">
                    <legend className="mb-1 text-xs font-medium text-gray-700" title={t('ageBandsHelp')}>{t('ageBandsLabel')}</legend>
                    {(['baby', 'child', 'teen'] as const).map((b) => {
                      const on = ageBands.includes(b)
                      return (
                        <button key={b} type="button" aria-pressed={on} onClick={() => setAgeBands(on ? ageBands.filter((x) => x !== b) : [...ageBands, b])} className={toggleCls(on)}>
                          {on && '✓ '}{t(`ageBand_${b}`)}
                        </button>
                      )
                    })}
                  </fieldset>
                  <label className="block text-xs font-medium text-gray-700" title={t('companionNoteHelp')}>
                    {t('companionNoteLabel')}
                    <textarea value={companionNote} onChange={(e) => setCompanionNote(e.target.value)} maxLength={500} rows={2} placeholder={t('companionNotePlaceholder')} className={input + ' mt-1 block w-full'} />
                  </label>
                </div>
              </details>
            </div>
          )}

          {tab === 'day' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {(['wedding', 'all', 'off'] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={dayOfMode === m} onClick={() => setDayOfMode(m)} className={toggleCls(dayOfMode === m)}>
                    {dayOfMode === m && '✓ '}{td(`mode_${m}`)}
                  </button>
                ))}
                <InfoTip text={tip('rsvpDayOf')} />
              </div>
              <p className="text-[11px] text-gray-400">{td('modeHelp', { tz: timezone })}</p>
              {dayOfMode !== 'off' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" role="switch" aria-checked={seatOn} onClick={() => setSeatOn(!seatOn)} className={toggleCls(seatOn)} title={seatOn && seatTime ? td('seatFinderHelp', { time: seatTime }) : td('seatFinderOffHelp')}>
                    {seatOn && '✓ '}{td('seatFinderToggle')}
                  </button>
                  <InfoTip text={tip('rsvpSeatFinder')} />
                  {seatOn && (
                    <label className="flex items-center gap-2 text-xs text-gray-600">
                      {td('seatFinderFrom')}
                      <input type="time" value={seatTime} onChange={(e) => setSeatTime(e.target.value)} className={input} />
                    </label>
                  )}
                </div>
              )}
              {dayOfMode !== 'off' && (
                <details className="text-xs text-gray-600">
                  <summary className="cursor-pointer select-none font-medium text-gray-700">
                    {td('itemsTitle')} <span className="font-normal text-gray-400">· {td('itemsCount', { count: blocks.filter((b) => b.guest_visible).length })}</span>
                  </summary>
                  <p className="mb-2 mt-1 text-[11px] text-gray-500">{td('itemsHelp')}</p>
                  <DayOfItemsEditor projectId={projectId} days={days} blocks={blocks} onBlocks={setBlocks} readOnly={readOnly} />
                </details>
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
          )}

          {/* Settings from every tab are saved together; the bar shows only when something changed. */}
          {dirty && (
            <div className="sticky bottom-2 z-10 flex flex-wrap items-center gap-3 rounded-full border border-amber-200 bg-amber-50/95 px-4 py-2 shadow-sm backdrop-blur">
              <span className="text-xs text-amber-800">{t('unsaved')}</span>
              <span className="flex-1" />
              <button type="button" onClick={save} disabled={busy !== null} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{busy === 'save' ? t('saving') : t('save')}</button>
            </div>
          )}

          {tab === 'page' && (
            <RsvpContentEditor
              projectId={projectId}
              teamId={teamId}
              origin={origin}
              cfg={cfg}
              onCfg={setCfg}
              onDirty={setContentDirty}
              welcome={welcome}
              onWelcome={setWelcome}
              onSaveWelcome={() => savePageSetting({ welcome_message: welcome.trim() || null })}
              order={order}
              onMove={(k, dir) => savePageSetting({ section_order: moveSection(order, k, dir) })}
              onGoTab={setTab}
              initialPhotos={initialPhotos}
              initialHotels={initialHotels}
              initialEvents={initialEvents}
              eventDate={eventDate}
              initialUrls={initialUrls}
              coupleNames={coupleNames}
              venueName={venueName}
            />
          )}
      </div>
    </section>
  )
}
