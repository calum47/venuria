'use client'

import { Fragment, useEffect, useRef, useState } from 'react'
import { TEXT, fill, type Lang } from '@/lib/rsvpText'
import type { RsvpStatus } from '@/lib/rsvp'
import type { PublicContent } from '@/lib/rsvpContent'
import type { RsvpSectionKey } from '@/lib/rsvpSections'
import RsvpHero from '@/components/rsvp/RsvpHero'
import { notifyEmbedScroll } from '@/lib/rsvpEmbed'
import RsvpMap, { type MapTexts } from './RsvpMap'
import { eventsNotInvited, lookupGuest, submitRsvp, type LookupResult, type SubmitResult } from './actions'

type Props = {
  token: string
  initialLang: Lang
  /** The welcome note in each language (the planner's own text where there is no translation). */
  welcomes: Record<Lang, string | null>
  coupleNames: string | null
  deadline: string | null
  /** Guests may add people who are not on the list (the planner reviews them). */
  allowNewPeople: boolean
  /** Guests may answer for people who are on the list, in the same submission. */
  allowAnswerForOthers: boolean
  /** Age bands asked for a child, in order: any of baby, child, teen. Empty = no age question. */
  ageBands: ('baby' | 'child' | 'teen')[]
  /** The planner's own words about who may come, in each language. */
  companionNotes: Record<Lang, string | null>
  venueName: string | null
  eventDate: string | null
  /** The page content in each language, so switching language switches the planner's text too. */
  contents: Record<Lang, PublicContent>
  /** Planner preview: 'live' = guests see the same page, 'off' = guests currently see "closed". */
  preview: 'live' | 'off' | null
  sectionOrder: RsvpSectionKey[]
  controllerName: string | null
  controllerEmail: string | null
  /**
   * Migration 107: the events guests answer for, in order, when there is more than one (empty = one question, as before).
   * The main one keeps the three answers; every other event is a Yes / No.
   */
  answerDays: AnswerDay[]
}

export type AnswerDay = { id: string; isMain: boolean; date: string | null; names: Record<Lang, string> }

type Step = 'name' | 'choose' | 'confirm' | 'answers' | 'done'

const MAX_COMPANIONS = 8
type Companion = { key: number; relation: 'partner' | 'child' | 'other'; name: string; status: RsvpStatus; dietary: string; age: string; days: Record<string, boolean>; notInvited: string[] }

const field = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20'
const primary = 'w-full rounded-lg bg-brand-600 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-50'
const secondary = 'w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-gray-700 hover:bg-gray-50'

/** "THURSDAY · 17 JUNE" for a day-by-day entry, in the guest's language. Upper-casing is done in CSS. */
function dayLabel(iso: string, lang: Lang): string {
  const locale = lang === 'en' ? 'en-GB' : lang === 'fr' ? 'fr-FR' : 'es-ES'
  const d = new Date(`${iso}T12:00:00`)
  return `${d.toLocaleDateString(locale, { weekday: 'long' })} · ${d.toLocaleDateString(locale, { day: 'numeric', month: 'long' })}`
}

function longDate(iso: string, lang: Lang): string {
  // en-GB, not plain 'en' (US order), for guests of an event in Spain.
  const locale = lang === 'en' ? 'en-GB' : lang === 'fr' ? 'fr-FR' : 'es-ES'
  return new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
}

/** "Fri 11 June" next to an event's name. */
function shortDay(iso: string, lang: Lang): string {
  const locale = lang === 'en' ? 'en-GB' : lang === 'fr' ? 'fr-FR' : 'es-ES'
  return new Date(`${iso}T12:00:00`).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'long' })
}

export default function RsvpForm({ token, initialLang, welcomes, coupleNames, deadline, allowNewPeople, allowAnswerForOthers, ageBands, companionNotes, venueName, eventDate, contents, preview, sectionOrder, controllerName, controllerEmail, answerDays }: Props) {
  const [lang, setLang] = useState<Lang>(initialLang)
  const [mapSelected, setMapSelected] = useState<string | null>(null)
  const t = TEXT[lang]
  const content = contents[lang]
  const welcome = welcomes[lang]

  const [step, setStep] = useState<Step>('name')
  const [name, setName] = useState('')
  const [matchedName, setMatchedName] = useState('')
  const [notOnList, setNotOnList] = useState(false)
  const [status, setStatus] = useState<RsvpStatus | ''>('')
  const [dietary, setDietary] = useState('')
  const [days, setDays] = useState<Record<string, boolean>>({})
  // Migration 108: extra events the guest filling in the form is not invited to; they are not asked about them.
  const [notInvited, setNotInvited] = useState<string[]>([])
  const extras = answerDays.filter((d) => !d.isMain)
  /** The events asked of one person: all of them, minus extra events they are not invited to. */
  const daysFor = (out: string[]) => answerDays.filter((d) => d.isMain || !out.includes(d.id))
  const allAnswered = (d: Record<string, boolean>, out: string[]) => extras.every((x) => out.includes(x.id) || typeof d[x.id] === 'boolean')
  const anyYes = (d: Record<string, boolean>, out: string[] = []) => extras.some((x) => !out.includes(x.id) && d[x.id] === true)
  /** Only the answers for events the person is asked about. */
  const sendDays = (d: Record<string, boolean>, out: string[]) => Object.fromEntries(Object.entries(d).filter(([k]) => !out.includes(k)))
  const checkCompanion = async (key: number, typed: string) => {
    if (extras.length === 0 || !typed.trim()) return
    try {
      const out = await eventsNotInvited(token, typed)
      setCompanions((c) => c.map((x) => (x.key === key && x.name === typed ? { ...x, notInvited: out } : x)))
    } catch {
      // Nothing to hide then: they are asked about every event.
    }
  }
  const dayTitle = (d: AnswerDay) => (d.date ? `${d.names[lang]} · ${shortDay(d.date, lang)}` : d.names[lang])
  const [choices, setChoices] = useState<string[]>([])
  const [companions, setCompanions] = useState<Companion[]>([])
  const nextKey = useRef(1)
  const showCompanions = allowNewPeople || allowAnswerForOthers
  const companionNote = companionNotes[lang]
  const ageLabelOf: Record<string, string> = { baby: t.ageBaby, child: t.ageChild, teen: t.ageTeen }
  const addCompanion = () =>
    setCompanions((c) => [...c, { key: nextKey.current++, relation: c.length === 0 ? 'partner' : 'child', name: '', status: 'attending', dietary: '', age: ageBands[0] ?? 'child', days: {}, notInvited: [] }])
  const patchCompanion = (key: number, patch: Partial<Companion>) => setCompanions((c) => c.map((x) => (x.key === key ? { ...x, ...patch } : x)))
  const removeCompanion = (key: number) => setCompanions((c) => c.filter((x) => x.key !== key))
  const [consent, setConsent] = useState(false)
  const [website, setWebsite] = useState('') // honeypot
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [closed, setClosed] = useState(false)

  // Inside an iframe on a planner's own website the host page is what scrolls, so when the guest moves to
  // the next step (or the thank-you), ask it to bring the form back into view. No-op outside an iframe.
  const firstStep = useRef(true)
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false
      return
    }
    notifyEmbedScroll(document.getElementById('rsvp-form'))
  }, [step])

  const lookupMessage = (r: LookupResult['state']): string | null => {
    switch (r) {
      case 'ambiguous': return t.ambiguous
      case 'rate_limited': return t.rateLimited
      case 'error': return t.generalError
      default: return null
    }
  }

  const runLookup = async (typed: string) => {
    if (!typed.trim() || busy) return
    setBusy(true)
    setMessage(null)
    try {
      const r = await lookupGuest(token, typed)
      if (r.state === 'closed') return setClosed(true)
      if (r.state === 'match') {
        setName(r.displayName)
        setMatchedName(r.displayName)
        setDietary(r.dietary ?? '')
        setNotInvited(r.notInvited ?? [])
        setNotOnList(false)
        return setStep('confirm')
      }
      if (r.state === 'choose') {
        setChoices(r.names)
        return setStep('choose')
      }
      if (r.state === 'none') {
        setNotOnList(true)
        setNotInvited([])
        setDietary('')
        return setStep('answers')
      }
      setMessage(lookupMessage(r.state))
    } catch {
      setMessage(t.generalError)
    } finally {
      setBusy(false)
    }
  }

  const onLookup = (e: React.FormEvent) => {
    e.preventDefault()
    void runLookup(name)
  }

  const submitMessage = (r: SubmitResult): string | null => {
    const who = 'index' in r ? companions[r.index - 1]?.name.trim() ?? '' : ''
    switch (r.result) {
      case 'rate_limited': return t.rateLimited
      case 'ambiguous': return t.ambiguous
      case 'person_ambiguous': return fill(t.personAmbiguous, { name: who })
      case 'not_on_list': return fill(t.personNotOnList, { name: who })
      case 'not_allowed': return fill(t.personNotAllowed, { name: who })
      case 'duplicate': return fill(t.personDuplicate, { name: who })
      case 'invalid':
      case 'error': return t.generalError
      default: return null
    }
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!status || !consent || busy || !allAnswered(days, notInvited)) return
    setBusy(true)
    setMessage(null)
    try {
      const r = await submitRsvp(token, {
        people: [
          { name: notOnList ? name : matchedName, status, dietary: coming ? dietary : '', ...(extras.length > 0 ? { days: sendDays(days, notInvited) } : {}) },
          ...companions.map((c) => ({
            name: c.name,
            relation: c.relation,
            status: c.status,
            dietary: c.status === 'declined' && !anyYes(c.days, c.notInvited) ? '' : c.dietary,
            ageGroup: c.relation === 'child' && ageBands.length > 0 ? c.age : undefined,
            ...(extras.length > 0 ? { days: sendDays(c.days, c.notInvited) } : {}),
          })),
        ],
        consent,
        website,
      })
      if (r.result === 'ok') return setStep('done')
      if (r.result === 'closed') return setClosed(true)
      if (r.result === 'ambiguous') {
        setStep('name')
        setMessage(t.ambiguous)
        return
      }
      setMessage(submitMessage(r))
    } catch {
      setMessage(t.generalError)
    } finally {
      setBusy(false)
    }
  }

  const coming = status === 'attending' || status === 'maybe' || anyYes(days, notInvited)
  const title = coupleNames?.trim() || venueName || t.invited
  const subtitle = [coupleNames?.trim() ? venueName : null, eventDate ? longDate(eventDate, lang) : null].filter(Boolean).join(' · ')

  const hero = (
    <RsvpHero
      coverUrl={content.coverUrl}
      coverView={content.coverView}
      coverMobileView={content.coverMobileView}
      eyebrow={t.invited}
      title={title}
      subtitle={subtitle}
      lang={lang}
      onLang={setLang}
      languageLabel={t.language}
    />
  )

  const intro = (
    <div className="space-y-3 text-center">
      <p className="whitespace-pre-line font-serif text-lg leading-relaxed text-gray-700 [font-size-adjust:0.47] [text-wrap:balance] sm:text-xl">{welcome?.trim() ? welcome : t.intro}</p>
      {deadline && <p className="inline-block rounded-full bg-brand-50 px-3 py-1 text-xs text-brand-800">{fill(t.deadline, { date: longDate(deadline, lang) })}</p>}
    </div>
  )

  const eventCount = content.details?.events.length ?? 0
  const photoCount = content.area?.photos.length ?? 0
  const hotelCount = content.hotels.length

  const details = content.details && (
    <section className="space-y-6">
      {content.details.events.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-center text-3xl font-medium text-gray-900">{t.dayByDayTitle}</h2>
          <div className="mx-auto h-px w-12 bg-brand-300" />
          <ol className="pt-3">
            {content.details.events.map((e) => (
              <li key={e.id} className="grid gap-x-6 gap-y-2 border-t border-gray-200 py-5 text-left first:border-t-0 sm:grid-cols-[9rem_1fr_1fr]">
                <div className="space-y-1">
                  {e.date && <p className="text-[11px] font-medium uppercase tracking-wide text-brand-700">{dayLabel(e.date, lang)}</p>}
                  {(e.startsAt || e.endsAt) && (
                    <p className="text-sm text-gray-800">{e.startsAt && e.endsAt ? `${e.startsAt} – ${e.endsAt}` : e.startsAt ? `${t.fromTime} ${e.startsAt}` : `${t.untilTime} ${e.endsAt}`}</p>
                  )}
                </div>
                <div className="space-y-1">
                  <h3 className="font-serif text-2xl leading-tight text-gray-900">{e.title}</h3>
                  {e.location && <p className="text-sm text-gray-600">{e.location}</p>}
                </div>
                {(e.description || e.tag) && (
                  <div className="space-y-2">
                    {e.description && <p className="whitespace-pre-line text-sm leading-relaxed text-gray-700">{e.description}</p>}
                    {e.tag && <p className="text-[11px] font-medium uppercase tracking-wide text-gray-500">{e.tag}</p>}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )

  const schedule = content.schedule && (
    <section className="space-y-4 rounded-2xl bg-brand-50/60 px-5 py-7 text-center">
      <h2 className="text-2xl font-medium text-gray-900">{content.schedule.title ?? t.weddingDayTitle}</h2>
      <div className="mx-auto h-px w-12 bg-brand-300" />
      {content.schedule.lines.length > 0 && (
        <ul className="space-y-1.5 text-sm text-gray-800">
          {content.schedule.lines.map((l, i) => <li key={i}>{l}</li>)}
        </ul>
      )}
      {content.schedule.mapUrl && (
        <a href={content.schedule.mapUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-block rounded-full border border-brand-300 bg-white px-4 py-1.5 text-sm text-brand-800 transition-colors hover:bg-brand-50">
          {t.openMap} ↗
        </a>
      )}
    </section>
  )

  const area = content.area && (
    <section className="space-y-4 border-t border-gray-100 pt-8">
      <h2 className="text-center text-3xl font-medium text-gray-900">{t.areaTitle}</h2>
      {content.area.text && <p className={`mx-auto max-w-2xl whitespace-pre-line text-sm leading-relaxed text-gray-700 ${content.area.text.length <= 240 ? 'text-center' : ''}`}>{content.area.text}</p>}
      {content.area.photos.length > 0 && (
        <div className="flex flex-wrap justify-center gap-3">
          {content.area.photos.map((p, i) => (
            <figure key={i} className={`space-y-1 ${photoCount === 1 ? 'w-full' : 'w-[calc(50%-0.375rem)] lg:w-[calc(33.333%-0.5rem)]'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket, not a local asset */}
              <img src={p.url} alt={p.caption ?? ''} loading="lazy" className="aspect-[4/3] w-full rounded-xl object-cover" />
              {p.caption && <figcaption className="text-xs text-gray-500">{p.caption}</figcaption>}
            </figure>
          ))}
        </div>
      )}
    </section>
  )

  const mapTexts: MapTexts = {
    mapHint: t.mapHint,
    venueLabel: t.venueLabel,
    openInGoogleMaps: t.openInGoogleMaps,
    visitWebsite: t.visitWebsite,
    bookingInfo: t.bookingInfo,
    distanceFromVenue: t.distanceFromVenue,
    closeCard: t.closeCard,
  }
  const hotels = (content.hotels.length > 0 || content.map) && (
    <section className="space-y-4 border-t border-gray-100 pt-8">
      <h2 className="text-center text-3xl font-medium text-gray-900">{content.hotels.length > 0 ? t.hotelsTitle : t.mapTitle}</h2>
      {content.map && (
        <div id="rsvp-map" className="scroll-mt-4">
          <RsvpMap
            venue={content.map.venue}
            venueName={venueName}
            venueMapUrl={content.venueMapUrl}
            hotels={content.hotels}
            selectedId={mapSelected}
            onSelect={setMapSelected}
            texts={mapTexts}
          />
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-4">
        {content.hotels.map((h, i) => (
          <div key={h.id} className={`overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm ${hotelCount === 1 ? 'w-full max-w-xl' : 'w-full sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.7rem)]'}`}>
            {h.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket, not a local asset
              <img src={h.imageUrl} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />
            )}
            <div className="space-y-1 p-4">
              <p className="font-serif text-xl font-semibold text-gray-900">
                {content.map && h.position && <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-gray-900 align-middle font-sans text-xs font-semibold">{i + 1}</span>}
                {h.name}
              </p>
              {h.address && <p className="text-xs text-gray-500">{h.address}</p>}
              {h.description && <p className="whitespace-pre-line text-sm text-gray-700">{h.description}</p>}
              {h.bookingNote && <p className="text-sm text-gray-700"><span className="font-medium">{t.bookingInfo}:</span> {h.bookingNote}</p>}
              {content.map && h.position && (
                <button
                  type="button"
                  onClick={() => {
                    setMapSelected(h.id)
                    document.getElementById('rsvp-map')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                  }}
                  className="mr-4 inline-block pt-1 text-sm text-brand-700 underline underline-offset-2 hover:text-brand-900"
                >
                  {t.showOnMap}
                </button>
              )}
              {h.url && (
                <a href={h.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-block pt-1 text-sm text-brand-700 underline underline-offset-2 hover:text-brand-900">
                  {t.visitWebsite} ↗
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  )

  const previewBanner = preview && (
    <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900" role="note">
      Planner preview. {preview === 'off' ? 'Guests currently see “RSVP is closed”: switch the link on (and check the last day to answer) to open it.' : 'This is what guests see.'} Answers sent from here are real.
    </p>
  )

  const closedBlock = (
    <div className="space-y-2 text-center">
      <h2 className="text-3xl font-medium text-gray-900">{t.closedTitle}</h2>
      <p className="text-sm text-gray-500">{t.closedBody}</p>
    </div>
  )

  const doneBlock = (
    <div className="space-y-3" role="status">
      <p className="rounded-2xl bg-brand-50 px-5 py-6 text-center font-serif text-2xl leading-snug text-brand-900 [font-size-adjust:0.47]">
        {status === 'declined' && !anyYes(days, notInvited) ? t.thanksDeclined : status === 'maybe' ? t.thanksMaybe : t.thanksAttending}
      </p>
      <p className="text-center text-sm text-gray-500">{t.changeViaCouple}</p>
    </div>
  )

  const formBlock = closed ? closedBlock : step === 'done' ? doneBlock : (
          <div className="space-y-5">
      {message && <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="alert">{message}</p>}

      {step === 'name' && (
        <form onSubmit={onLookup} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="rsvp-name" className="block text-sm font-medium text-gray-900">{t.nameLabel}</label>
            <input id="rsvp-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" className={field} />
            <p className="text-xs text-gray-500">{t.nameHelp}</p>
          </div>
          <button type="submit" disabled={busy || !name.trim()} className={primary}>{busy ? t.checking : t.continue}</button>
        </form>
      )}

      {step === 'choose' && (
        <div className="space-y-3">
          <p className="text-sm font-medium text-gray-900">{t.chooseTitle}</p>
          <p className="text-xs text-gray-500">{t.chooseHelp}</p>
          {choices.map((c) => (
            <button key={c} type="button" disabled={busy} onClick={() => void runLookup(c)} className={secondary}>{c}</button>
          ))}
          <button type="button" onClick={() => { setStep('name'); setMessage(null) }} className={secondary}>{t.back}</button>
        </div>
      )}

      {step === 'confirm' && (
        <div className="space-y-3">
          <p className="text-sm text-gray-500">{t.confirmTitle}</p>
          <p className="rounded-xl bg-brand-50 px-4 py-4 text-center font-serif text-2xl font-semibold text-gray-900 [font-size-adjust:0.47]">{matchedName}</p>
          <p className="text-xs text-gray-500">{t.continuingNote}</p>
          <button type="button" onClick={() => setStep('answers')} className={primary}>{t.yesMe}</button>
          <button type="button" onClick={() => { setStep('name'); setMessage(null) }} className={secondary}>{t.notMe}</button>
        </div>
      )}

      {step === 'answers' && (
        <form onSubmit={onSubmit} className="space-y-4">
          <p className="text-sm font-medium text-gray-900">{notOnList ? name.trim() : matchedName}</p>
          {notOnList && <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-600">{t.noMatch}</p>}

          {(answerDays.length > 0 ? daysFor(notInvited) : [null]).map((d) =>
            d === null || d.isMain ? (
              <fieldset key={d?.id ?? 'main'} className="space-y-2">
                <legend className="text-sm font-medium text-gray-900">{d ? dayTitle(d) : t.attendQ}</legend>
                {(['attending', 'declined', 'maybe'] as const).map((s) => (
                  <label key={s} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 text-sm ${status === s ? 'border-brand-600 bg-brand-50' : 'border-gray-300 bg-white'}`}>
                    <input type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)} />
                    {t[s]}
                  </label>
                ))}
              </fieldset>
            ) : (
              <fieldset key={d.id} className="flex flex-wrap items-center gap-2">
                <legend className="sr-only">{dayTitle(d)}</legend>
                <span aria-hidden className="min-w-0 flex-1 text-sm font-medium text-gray-900">{dayTitle(d)}</span>
                {([true, false] as const).map((v) => (
                  <label key={String(v)} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm ${days[d.id] === v ? 'border-brand-600 bg-brand-50' : 'border-gray-300 bg-white'}`}>
                    <input type="radio" name={`day-${d.id}`} checked={days[d.id] === v} onChange={() => setDays((x) => ({ ...x, [d.id]: v }))} />
                    {v ? t.eventYes : t.eventNo}
                  </label>
                ))}
              </fieldset>
            ),
          )}

          {coming && (
            <div className="space-y-1">
              <label htmlFor="rsvp-diet" className="block text-sm font-medium text-gray-900">{t.dietaryLabel}</label>
              <textarea id="rsvp-diet" value={dietary} onChange={(e) => setDietary(e.target.value)} maxLength={500} rows={2} className={field} />
              <p className="text-xs text-gray-500">{t.dietaryHelp}</p>
            </div>
          )}

          {showCompanions && (
            <fieldset className="space-y-3 rounded-xl border border-gray-200 p-3">
              <legend className="px-1 text-sm font-medium text-gray-900">{t.companionsTitle}</legend>
              <p className="text-xs text-gray-500">{t.companionsHelp}</p>
              {companionNote?.trim() && <p className="whitespace-pre-line rounded-md bg-brand-50 px-3 py-2 text-xs text-brand-900">{companionNote}</p>}
              {companions.map((c) => (
                <div key={c.key} className="space-y-2 rounded-lg bg-gray-50 p-3">
                  <div className="flex items-end gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <label htmlFor={`rel-${c.key}`} className="block text-xs font-medium text-gray-700">{t.relationLabel}</label>
                      <select id={`rel-${c.key}`} value={c.relation} onChange={(e) => patchCompanion(c.key, { relation: e.target.value as Companion['relation'] })} className={field}>
                        <option value="partner">{t.relPartner}</option>
                        <option value="child">{t.relChild}</option>
                        <option value="other">{t.relOther}</option>
                      </select>
                    </div>
                    <button type="button" onClick={() => removeCompanion(c.key)} className="shrink-0 rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-xs text-gray-700 hover:bg-gray-50">{t.removePerson}</button>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={`cn-${c.key}`} className="block text-xs font-medium text-gray-700">{t.companionName}</label>
                    <input id={`cn-${c.key}`} value={c.name} onChange={(e) => patchCompanion(c.key, { name: e.target.value, notInvited: [] })} onBlur={(e) => void checkCompanion(c.key, e.target.value)} maxLength={120} className={field} />
                    <p className="text-xs text-gray-500">{t.companionNameHelp}</p>
                  </div>
                  {c.relation === 'child' && ageBands.length > 0 && (
                    <div className="space-y-1">
                      <label htmlFor={`age-${c.key}`} className="block text-xs font-medium text-gray-700">{t.ageLabel}</label>
                      <select id={`age-${c.key}`} value={c.age} onChange={(e) => patchCompanion(c.key, { age: e.target.value })} className={field}>
                        {ageBands.map((a) => <option key={a} value={a}>{ageLabelOf[a]}</option>)}
                      </select>
                    </div>
                  )}
                  {(answerDays.length > 0 ? daysFor(c.notInvited) : [null]).map((d) =>
                    d === null || d.isMain ? (
                      <div key={d?.id ?? 'main'} className="space-y-1">
                        <label htmlFor={`st-${c.key}`} className="block text-xs font-medium text-gray-700">{d ? dayTitle(d) : t.personAttendQ}</label>
                        <select id={`st-${c.key}`} value={c.status} onChange={(e) => patchCompanion(c.key, { status: e.target.value as RsvpStatus })} className={field}>
                          {(['attending', 'declined', 'maybe'] as const).map((s) => <option key={s} value={s}>{t[s]}</option>)}
                        </select>
                      </div>
                    ) : (
                      <div key={d.id} className="space-y-1">
                        <label htmlFor={`sd-${c.key}-${d.id}`} className="block text-xs font-medium text-gray-700">{dayTitle(d)}</label>
                        <select
                          id={`sd-${c.key}-${d.id}`}
                          value={c.days[d.id] === undefined ? '' : c.days[d.id] ? 'yes' : 'no'}
                          onChange={(e) => patchCompanion(c.key, { days: { ...c.days, [d.id]: e.target.value === 'yes' } })}
                          className={field}
                        >
                          {c.days[d.id] === undefined && <option value="" disabled>{t.eventChoose}</option>}
                          <option value="yes">{t.eventYes}</option>
                          <option value="no">{t.eventNo}</option>
                        </select>
                      </div>
                    ),
                  )}
                  {(c.status !== 'declined' || anyYes(c.days, c.notInvited)) && (
                    <div className="space-y-1">
                      <label htmlFor={`cd-${c.key}`} className="block text-xs font-medium text-gray-700">{t.personDietary}</label>
                      <textarea id={`cd-${c.key}`} value={c.dietary} onChange={(e) => patchCompanion(c.key, { dietary: e.target.value })} maxLength={500} rows={2} className={field} />
                    </div>
                  )}
                </div>
              ))}
              {companions.length < MAX_COMPANIONS && (
                <button type="button" onClick={addCompanion} className={secondary}>+ {t.addPerson}</button>
              )}
            </fieldset>
          )}

          {/* Honeypot: invisible to people, tempting to bots. */}
          <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
            <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></label>
          </div>

          <div className="space-y-1">
            <label className="flex items-start gap-2 text-sm text-gray-900">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" required />
              <span>{t.consent}</span>
            </label>
            {controllerName && (
              <p className="pl-6 text-xs text-gray-500">
                {controllerEmail ? fill(t.controller, { company: controllerName, email: controllerEmail }) : fill(t.controllerNoEmail, { company: controllerName })}
              </p>
            )}
            {coming && <p className="pl-6 text-xs text-gray-500">{t.privacy}</p>}
          </div>

          <button type="submit" disabled={busy || !status || !consent || !allAnswered(days, notInvited) || companions.some((c) => !c.name.trim() || !allAnswered(c.days, c.notInvited))} className={primary}>
            {busy ? t.sending : t.submit}
          </button>
          <button type="button" onClick={() => { setStep('name'); setMessage(null) }} className={secondary}>{t.back}</button>
        </form>
      )}
          </div>
        )

  // Each block is only as wide as what it holds: short text stays in a centred column, while a long programme, a
  // handful of photos or several hotels get the room. Literal class names, so Tailwind can see them.
  const sectionWidth: Record<RsvpSectionKey, string> = {
    details: eventCount <= 1 ? 'max-w-2xl' : eventCount === 2 ? 'max-w-3xl' : 'max-w-5xl',
    schedule: (content.schedule?.lines.length ?? 0) > 10 ? 'max-w-2xl' : 'max-w-xl',
    form: 'max-w-xl',
    area: photoCount <= 1 ? 'max-w-2xl' : photoCount === 2 ? 'max-w-3xl' : 'max-w-6xl',
    hotels: content.map || hotelCount >= 3 ? 'max-w-6xl' : hotelCount === 2 ? 'max-w-3xl' : 'max-w-xl',
  }
  const sections: Record<RsvpSectionKey, React.ReactNode> = { details, schedule, form: formBlock, area, hotels }

  return (
    <article className="overflow-hidden bg-white shadow-lg sm:rounded-3xl">
      {hero}
      <div className="space-y-8 px-5 pb-10 pt-8 sm:px-10 lg:px-16">
        {previewBanner && <div className="mx-auto w-full max-w-2xl">{previewBanner}</div>}
        <div className="mx-auto w-full max-w-2xl">{intro}</div>
        {sectionOrder.map((k) => (
          <Fragment key={k}>{sections[k] && <div id={k === 'form' ? 'rsvp-form' : undefined} className={`mx-auto w-full ${sectionWidth[k]}`}>{sections[k]}</div>}</Fragment>
        ))}
      </div>
    </article>
  )
}
