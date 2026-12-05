import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import InfoTip from '@/components/ui/InfoTip'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { getProjectHeader } from '@/lib/projectHeader'
import { RSVP_MEDIA_BUCKET } from '@/lib/rsvpContent'
import { DEFAULT_TIMEZONE } from '@/lib/dayOf'
import type { DbGuest, DbProjectDay, DbProjectRsvp, DbRsvpDay, DbRsvpEvent, DbRsvpHotel, DbRsvpPhoto, DbTimetableBlock } from '@/types/db'
import ViewOnlyBanner from '@/components/ViewOnlyBanner'
import RsvpPageApp from './RsvpPageApp'

/**
 * The guests' RSVP page: link, preview, sections, cover, hotels, programme, day-of view and find-your-seat.
 * Its own section so the guest list doesn't load all of this (photos, hotels, signed image URLs) on every visit.
 */
export default async function RsvpPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const t = await getTranslations('Rsvp')
  const tip = await getTranslations('Tips')
  const supabase = await createClient()
  const [ctx, header] = await Promise.all([getPlannerContext(supabase), getProjectHeader(projectId)])
  if (!ctx || !header) notFound()

  const [{ data: project }, rsvpRes, photosRes, hotelsRes, eventsRes, daysRes, blocksRes, guestsRes, rsvpDaysRes] = await Promise.all([
    supabase.from('projects').select('id, event_date, couple_names, venues(name, timezone)').eq('id', projectId).maybeSingle(),
    supabase.from('project_rsvp').select('*').eq('project_id', projectId).maybeSingle(),
    supabase.from('project_rsvp_photos').select('*').eq('project_id', projectId).order('position').order('created_at'),
    supabase.from('project_rsvp_hotels').select('*').eq('project_id', projectId).order('position').order('created_at'),
    supabase.from('project_rsvp_events').select('*').eq('project_id', projectId).order('event_date', { nullsFirst: false }).order('starts_at', { nullsFirst: false }).order('position'),
    supabase.from('project_days').select('*').eq('project_id', projectId).order('position').order('created_at'),
    supabase.from('timetable_blocks').select('*').eq('project_id', projectId).order('start_min'),
    supabase.from('guests').select('*').eq('project_id', projectId).order('name'),
    // Migration 107 (empty before it has run).
    supabase.from('project_rsvp_days').select('*').eq('project_id', projectId).order('position').order('created_at'),
  ])
  if (!project) notFound()

  const rsvpCfg = (rsvpRes.data ?? null) as DbProjectRsvp | null
  const photos = (photosRes.data ?? []) as DbRsvpPhoto[]
  const hotels = (hotelsRes.data ?? []) as DbRsvpHotel[]
  const paths = [rsvpCfg?.cover_path, ...photos.map((p) => p.path), ...hotels.map((x) => x.image_path)].filter((p): p is string => !!p)
  const urls: Record<string, string> = {}
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage.from(RSVP_MEDIA_BUCKET).createSignedUrls(paths, 3600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl
  }

  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  const venue = project.venues as unknown as { name: string; timezone: string | null } | null
  const readOnly = header.access === 'view'

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5 3xl:max-w-[100rem]">
        <h1 className="flex items-center gap-2 font-serif text-3xl font-semibold text-gray-900">{t('pageTitle')}<InfoTip text={tip('rsvpLanguage')} /></h1>
        {readOnly && <ViewOnlyBanner />}
        <RsvpPageApp
          projectId={projectId}
          origin={`${proto}://${host}`}
          initial={rsvpCfg}
          guests={(guestsRes.data ?? []) as DbGuest[]}
          teamId={ctx.team.id}
          initialPhotos={photos}
          initialHotels={hotels}
          initialEvents={(eventsRes.data ?? []) as DbRsvpEvent[]}
          eventDate={project.event_date}
          initialUrls={urls}
          hasContactEmail={!!ctx.team.contactEmail}
          coupleNames={project.couple_names}
          venueName={venue?.name ?? null}
          days={(daysRes.data ?? []) as DbProjectDay[]}
          blocks={(blocksRes.data ?? []) as DbTimetableBlock[]}
          timezone={venue?.timezone ?? DEFAULT_TIMEZONE}
          rsvpDays={rsvpDaysRes.error ? [] : ((rsvpDaysRes.data ?? []) as DbRsvpDay[])}
          readOnly={readOnly}
        />
      </div>
    </main>
  )
}
