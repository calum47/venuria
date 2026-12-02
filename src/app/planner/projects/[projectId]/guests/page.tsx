import { projectTitle } from '@/lib/projectTitle'
import Link from 'next/link'
import CoupleChangesNotice from '@/components/couple/CoupleChangesNotice'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { formatDate } from '@/lib/projectDates'
import { GUEST_PHOTOS_BUCKET, buildSeatIndex, type SeatInfo } from '@/lib/guests'
import { buildSeatIndex as buildTableIndex, tableName, type RawCatalog, type RawObject, type RawRoom } from '@/lib/seatFinder'
import { RSVP_MEDIA_BUCKET } from '@/lib/rsvpContent'
import type { DbGuest, DbGuestFamily, DbGuestLink, DbGuestRsvpVersion, DbGuestStay, DbGuestStayDismissal, DbStaff, DbTeamVendor, DbProjectDay, DbProjectRsvp, DbRsvpEvent, DbRsvpHotel, DbRsvpPhoto, DbTimetableBlock } from '@/types/db'
import { DEFAULT_TIMEZONE } from '@/lib/dayOf'
import GuestsApp from './GuestsApp'
import { getProjectAccess } from '@/lib/projectAccess'
import ViewOnlyBanner from '@/components/ViewOnlyBanner'

type Params = { projectId: string }

/**
 * Guest list: photo, family, dietary needs, flags, seat per room and hotel per night. Planner team only.
 * Seats are read-only here (placed in the editor). Photo URLs are signed once, server-side.
 */
export default async function GuestsPage({
  params,
  searchParams,
}: {
  params: Promise<Params>
  searchParams: Promise<{ guest?: string | string[]; tab?: string | string[] }>
}) {
  const { projectId } = await params
  const { guest: guestParam, tab: tabParam } = await searchParams
  const preselect = typeof guestParam === 'string' ? guestParam : null
  const supabase = await createClient()
  const t = await getTranslations('Guests')
  const tc = await getTranslations('Common')
  const locale = (await getLocale()) as Locale
  const ctx = await getPlannerContext(supabase)
  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{(await getTranslations('Planner'))('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }

  const { data: project } = await supabase
    .from('projects')
    .select('id, event_date, venue_id, couple_names, venues(name, timezone)')
    .eq('id', projectId)
    .maybeSingle()
  if (!project) notFound()
  const access = await getProjectAccess(supabase, projectId)

  const [guestsRes, familiesRes, staysRes, assignRes, objectsRes, roomsRes, rsvpRes, rsvpPhotosRes, rsvpHotelsRes, rsvpEventsRes, linksRes, versionsRes, daysRes, blocksRes, staffRes, vendorsRes, dismissalsRes] = await Promise.all([
    supabase.from('guests').select('*').eq('project_id', projectId).order('name'),
    supabase.from('guest_families').select('*').eq('project_id', projectId).order('name'),
    supabase.from('guest_stays').select('*').eq('project_id', projectId).order('night'),
    supabase.from('seat_assignments').select('guest_id, layout_object_id').eq('project_id', projectId),
    supabase.from('layout_objects').select('id, room_id, catalog_item_id, position_x_cm, position_y_cm, rotation_deg, extra_data').eq('project_id', projectId),
    project.venue_id
      ? supabase.from('rooms').select('id, name, floor_polygon, bounding_box_width_cm, bounding_box_depth_cm').eq('venue_id', project.venue_id)
      : Promise.resolve({ data: [], error: null }),
    supabase.from('project_rsvp').select('*').eq('project_id', projectId).maybeSingle(),
    supabase.from('project_rsvp_photos').select('*').eq('project_id', projectId).order('position').order('created_at'),
    supabase.from('project_rsvp_hotels').select('*').eq('project_id', projectId).order('position').order('created_at'),
    supabase.from('project_rsvp_events').select('*').eq('project_id', projectId).order('event_date', { nullsFirst: false }).order('starts_at', { nullsFirst: false }).order('position'),
    supabase.from('guest_links').select('*').eq('project_id', projectId),
    supabase.from('guest_rsvp_versions').select('*').eq('project_id', projectId).order('id', { ascending: false }).limit(5000),
    supabase.from('project_days').select('*').eq('project_id', projectId).order('position').order('created_at'),
    supabase.from('timetable_blocks').select('*').eq('project_id', projectId).order('start_min'),
    supabase.from('project_staff').select('*').eq('project_id', projectId).order('name'),
    supabase.from('team_vendors').select('*').eq('team_id', ctx.team.id).order('name'),
    supabase.from('guest_stay_dismissals').select('*').eq('project_id', projectId),
  ])

  const objects = objectsRes.data ?? []
  const catalogIds = [...new Set(objects.map((o) => o.catalog_item_id))]
  const catalogRes = catalogIds.length
    ? await supabase.from('catalog_items').select('id, name, category, width_cm, depth_cm').in('id', catalogIds)
    : { data: [], error: null }

  const roomNames = Object.fromEntries((roomsRes.data ?? []).map((r) => [r.id, r.name as string]))
  const catalogNames = Object.fromEntries((catalogRes.data ?? []).map((c) => [c.id, c.name as string]))
  // Seats at tables are named and numbered exactly as guests see them (seat finder, Live day, PDF):
  // the table's label or "Table 8", chairs counted clockwise. Anything else (e.g. ceremony chairs) keeps the old naming.
  const assignments = assignRes.data ?? []
  const rawRooms: RawRoom[] = ((roomsRes.data ?? []) as { id: string; name: string; floor_polygon?: { x: number; y: number }[] | null; bounding_box_width_cm?: number; bounding_box_depth_cm?: number }[]).map((r) => ({
    id: r.id,
    name: r.name,
    polygon: Array.isArray(r.floor_polygon) ? r.floor_polygon : [],
    widthCm: r.bounding_box_width_cm ?? 0,
    depthCm: r.bounding_box_depth_cm ?? 0,
  }))
  const rawCatalog: RawCatalog = Object.fromEntries((catalogRes.data ?? []).map((c) => [c.id, c]))
  const tableIndex = buildTableIndex(objects as RawObject[], rawCatalog, rawRooms, assignments, (guestsRes.data ?? []) as { id: string; name: string }[])
  const tableWord = (await getTranslations('DayOf'))('tableN', { n: '{n}' })
  const chairSeat = new Map<string, SeatInfo>()
  for (const tv of tableIndex.tables) for (const c of tv.chairs) chairSeat.set(c.id, { room: tv.roomName, table: tableName(tv, tableWord), seat: c.n })
  const seats = buildSeatIndex(objects, assignments.filter((a) => !chairSeat.has(a.layout_object_id)), roomNames, catalogNames, t)
  for (const a of assignments) {
    const s = chairSeat.get(a.layout_object_id)
    if (s) (seats[a.guest_id] ??= []).push(s)
  }

  const guests = (guestsRes.data ?? []) as DbGuest[]
  const paths = guests.map((g) => g.photo_path).filter((p): p is string => !!p)
  const photoUrls: Record<string, string> = {}
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage.from(GUEST_PHOTOS_BUCKET).createSignedUrls(paths, 3600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) photoUrls[s.path] = s.signedUrl
  }

  const loadError =
    guestsRes.error ?? familiesRes.error ?? staysRes.error ?? assignRes.error ?? objectsRes.error ?? roomsRes.error ?? rsvpRes.error ?? rsvpPhotosRes.error ?? rsvpHotelsRes.error ?? rsvpEventsRes.error ?? linksRes.error ?? versionsRes.error ?? daysRes.error ?? blocksRes.error ?? staffRes.error ?? vendorsRes.error ?? dismissalsRes.error ?? catalogRes.error
  const rsvpCfg = (rsvpRes.data ?? null) as DbProjectRsvp | null
  const rsvpPhotos = (rsvpPhotosRes.data ?? []) as DbRsvpPhoto[]
  const rsvpHotels = (rsvpHotelsRes.data ?? []) as DbRsvpHotel[]
  const rsvpEvents = (rsvpEventsRes.data ?? []) as DbRsvpEvent[]
  const rsvpPaths = [rsvpCfg?.cover_path, ...rsvpPhotos.map((p) => p.path), ...rsvpHotels.map((x) => x.image_path)].filter((p): p is string => !!p)
  const rsvpUrls: Record<string, string> = {}
  if (rsvpPaths.length > 0) {
    const { data: signed } = await supabase.storage.from(RSVP_MEDIA_BUCKET).createSignedUrls(rsvpPaths, 3600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) rsvpUrls[s.path] = s.signedUrl
  }

  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  const origin = `${proto}://${host}`
  const venueName = (project.venues as unknown as { name: string } | null)?.name ?? tc('unknownVenue')
  const title = projectTitle(project.couple_names, venueName)

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="max-w-6xl 3xl:max-w-[100rem] mx-auto space-y-5">
        <div>
          <Link href={`/planner/projects/${projectId}`} className="text-sm text-gray-500 hover:text-gray-900">← {title}</Link>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-gray-900">{t('pageTitle')}</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {venueName}
            {project.event_date ? ` · ${formatDate(project.event_date, locale)}` : ''} · {t('teamOnly')}
          </p>
        </div>

        <CoupleChangesNotice projectId={projectId} area="guests" />

        {loadError && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {t('loadError', { message: loadError.message })}
          </p>
        )}

        {access === 'view' && <ViewOnlyBanner />}
        <GuestsApp
          readOnly={access === 'view'}
          projectId={projectId}
          teamId={ctx.team.id}
          eventDate={project.event_date}
          initialGuests={guests}
          initialFamilies={(familiesRes.data ?? []) as DbGuestFamily[]}
          initialStays={(staysRes.data ?? []) as DbGuestStay[]}
          initialStaff={(staffRes.data ?? []) as DbStaff[]}
          vendors={(vendorsRes.data ?? []) as DbTeamVendor[]}
          initialDismissals={(dismissalsRes.data ?? []) as DbGuestStayDismissal[]}
          initialLinks={(linksRes.data ?? []) as DbGuestLink[]}
          initialVersions={(versionsRes.data ?? []) as DbGuestRsvpVersion[]}
          seats={seats}
          initialSelectedId={guests.some((g) => g.id === preselect) ? preselect : null}
          initialTab={tabParam === 'rsvp' ? 'rsvp' : tabParam === 'staff' ? 'staff' : 'guests'}
          initialPhotoUrls={photoUrls}
          initialRsvp={rsvpCfg}
          initialRsvpPhotos={rsvpPhotos}
          initialRsvpHotels={rsvpHotels}
          initialRsvpEvents={rsvpEvents}
          initialRsvpUrls={rsvpUrls}
          coupleNames={project.couple_names}
          venueName={(project.venues as unknown as { name: string } | null)?.name ?? null}
          origin={origin}
          hasContactEmail={!!ctx.team.contactEmail}
          timetableDays={(daysRes.data ?? []) as DbProjectDay[]}
          timetableBlocks={(blocksRes.data ?? []) as DbTimetableBlock[]}
          timezone={(project.venues as unknown as { timezone: string | null } | null)?.timezone ?? DEFAULT_TIMEZONE}
        />
      </div>
    </main>
  )
}
