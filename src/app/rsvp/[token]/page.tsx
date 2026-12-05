import { normalizeSectionOrder } from '@/lib/rsvpSections'
import { createAdminClient } from '@/lib/supabase/admin'
import { isPlausibleToken, rsvpOpen } from '@/lib/rsvp'
import { RSVP_MEDIA_BUCKET, buildPublicContent, scheduleLines, type PublicContent, type PublicEvent } from '@/lib/rsvpContent'
import { loadDayOf, projectTimezone } from '@/lib/dayOfServer'
import { nowMs, zonedToEpoch } from '@/lib/dayOf'
import { parsePreviewAt, plannerCanPreview } from '@/lib/rsvpPreview'
import { LANGS, TEXT, pickLang, type Lang } from '@/lib/rsvpText'
import { pickText } from '@/lib/rsvpTranslations'
import type { DbProjectRsvp, DbRsvpDay, DbRsvpEvent, DbRsvpHotel, DbRsvpPhoto } from '@/types/db'
import { activeDays } from '@/lib/rsvpDays'
import EmbedBridge from '@/components/rsvp/EmbedBridge'
import RsvpForm from './RsvpForm'
import DayOfView from './DayOfView'

export const dynamic = 'force-dynamic'
// Link-only page: keep it out of search engines.
export const metadata = { title: 'RSVP', robots: { index: false, follow: false } }

type Props = {
  params: Promise<{ token: string }>
  searchParams: Promise<{ lang?: string | string[]; preview?: string | string[]; at?: string | string[] }>
}

/**
 * Public RSVP page. No account, so it reads with the service-role client and exposes only what a guest needs.
 * A wrong, switched-off or expired link all show the same "closed" page. ?preview=1 lets a signed-in planner
 * of the project see it while the link is off; ?preview=1&at=2027-05-21T15:45 shows the day view as at that moment (venue time).
 * On an event day (migration 071) the link shows the day view instead of the form, even after "Answer by".
 */
export default async function RsvpPage({ params, searchParams }: Props) {
  const { token } = await params
  const sp = await searchParams
  const admin = createAdminClient()
  let cfg: DbProjectRsvp | null = null
  if (isPlausibleToken(token)) {
    const { data } = await admin.from('project_rsvp').select('*').eq('token', token).maybeSingle()
    cfg = (data as DbProjectRsvp | null) ?? null
  }
  // A guest's own choice (?lang=) wins; otherwise the language the planner picked.
  const lang = pickLang(typeof sp.lang === 'string' ? sp.lang : null, cfg?.default_lang)
  const t = TEXT[lang]

  const previewOk = !!cfg && sp.preview === '1' ? await plannerCanPreview(cfg.project_id) : false

  // The day view: on an event day (venue time) the link reopens with that day's schedule, whatever "Answer by" says.
  let dayOf: Awaited<ReturnType<typeof loadDayOf>> = null
  let simulated = false
  if (cfg && (cfg.enabled || previewOk)) {
    const tz = await projectTimezone(admin, cfg.project_id)
    const { data: p } = await admin.from('projects').select('event_date').eq('id', cfg.project_id).maybeSingle()
    const at = previewOk ? parsePreviewAt(sp.at) : null
    simulated = !!at
    dayOf = await loadDayOf(admin, cfg, p?.event_date ?? null, tz, at ? zonedToEpoch(tz, at.date, at.min) : nowMs())
  }
  const live = !!cfg && cfg.enabled && (rsvpOpen(cfg.deadline) || !!dayOf)

  if (!cfg || (!live && !previewOk)) {
    return (
      <main className="flex min-h-screen w-full items-start justify-center bg-gray-50 px-4 py-10 sm:items-center">
        <EmbedBridge />
        <div className="w-full max-w-xl space-y-2 rounded-xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-semibold text-gray-900">{t.closedTitle}</h1>
          <p className="text-sm text-gray-500">{t.closedBody}</p>
        </div>
      </main>
    )
  }

  const [{ data: project }, { data: photoRows }, { data: hotelRows }, { data: eventRows }, { data: dayRows }] = await Promise.all([
    admin.from('projects').select('event_date, couple_names, team_id, venues(name)').eq('id', cfg.project_id).maybeSingle(),
    admin.from('project_rsvp_photos').select('*').eq('project_id', cfg.project_id).order('position').order('created_at'),
    admin.from('project_rsvp_hotels').select('*').eq('project_id', cfg.project_id).order('position').order('created_at'),
    admin.from('project_rsvp_events').select('*').eq('project_id', cfg.project_id).order('position').order('created_at'),
    // Migration 107: the events guests answer for (an error, e.g. before the migration, just means none).
    admin.from('project_rsvp_days').select('*').eq('project_id', cfg.project_id).order('position').order('created_at'),
  ])
  const answerDays = activeDays((dayRows ?? []) as DbRsvpDay[]).map((d) => ({
    id: d.id,
    isMain: d.is_main,
    date: d.event_date,
    names: Object.fromEntries(LANGS.map((l) => [l, pickText(d.translations, l, 'name', d.name) ?? d.name])) as Record<Lang, string>,
  }))
  const photos = (photoRows ?? []) as DbRsvpPhoto[]
  const hotels = (hotelRows ?? []) as DbRsvpHotel[]

  const paths = [cfg.cover_path, ...photos.map((p) => p.path), ...hotels.map((x) => x.image_path)].filter((p): p is string => !!p)
  const urls: Record<string, string> = {}
  if (paths.length > 0) {
    const { data: signed } = await admin.storage.from(RSVP_MEDIA_BUCKET).createSignedUrls(paths, 3600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl
  }

  const venueName = (project?.venues as unknown as { name: string } | null)?.name ?? null

  // Who is responsible for the guests' data: the planner's company (falls back to the team name).
  const { data: team } = project?.team_id
    ? await admin.from('teams').select('name, company_name, contact_email').eq('id', project.team_id).maybeSingle()
    : { data: null }
  const controllerName = team?.company_name?.trim() || team?.name || null
  const controllerEmail = team?.contact_email?.trim() || null

  const contents = Object.fromEntries(LANGS.map((l) => [l, buildPublicContent(cfg, photos, hotels, urls, l, (eventRows ?? []) as DbRsvpEvent[])])) as Record<Lang, PublicContent>

  if (dayOf) {
    // That day's day-by-day entries are shown on the day even if the planner hid the section before it.
    const day = dayOf.date
    const dayEvents = Object.fromEntries(
      LANGS.map((l) => [l, (buildPublicContent({ ...cfg, show_details: true }, [], [], {}, l, ((eventRows ?? []) as DbRsvpEvent[]).filter((e) => e.event_date === day)).details?.events ?? []) as PublicEvent[]]),
    ) as Record<Lang, PublicEvent[]>
    const fallbackLines = Object.fromEntries(LANGS.map((l) => [l, scheduleLines(pickText(cfg.translations, l, 'schedule', cfg.schedule))])) as Record<Lang, string[]>
    return (
      <main className="flex min-h-screen w-full items-start justify-center bg-gradient-to-b from-brand-50 via-gray-50 to-gray-50 px-0 py-0 sm:py-8">
        <EmbedBridge />
        <div className="w-full sm:w-[90%]">
          <DayOfView
            token={token}
            initialLang={lang}
            coupleNames={project?.couple_names ?? null}
            venueName={venueName}
            contents={contents}
            dayEvents={dayEvents}
            fallbackLines={fallbackLines}
            initial={dayOf}
            simulated={simulated}
            preview={previewOk}
          />
        </div>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen w-full items-start justify-center bg-gradient-to-b from-brand-50 via-gray-50 to-gray-50 px-0 py-0 sm:py-8">
      <EmbedBridge />
      <div className="w-full sm:w-[90%]">
        <RsvpForm
          token={token}
          initialLang={lang}
          welcomes={Object.fromEntries(LANGS.map((l) => [l, pickText(cfg.translations, l, 'welcome_message', cfg.welcome_message)])) as Record<Lang, string | null>}
          coupleNames={project?.couple_names ?? null}
          deadline={cfg.deadline}
          allowNewPeople={cfg.allow_plus_one}
          allowAnswerForOthers={cfg.allow_answer_for_others}
          ageBands={cfg.age_bands}
          answerDays={answerDays}
          companionNotes={Object.fromEntries(LANGS.map((l) => [l, pickText(cfg.translations, l, 'companion_note', cfg.companion_note)])) as Record<Lang, string | null>}
          venueName={venueName}
          eventDate={project?.event_date ?? null}
          contents={contents}
          preview={previewOk ? (live ? 'live' : 'off') : null}
          sectionOrder={normalizeSectionOrder(cfg.section_order)}
          controllerName={controllerName}
          controllerEmail={controllerEmail}
        />
      </div>
    </main>
  )
}
