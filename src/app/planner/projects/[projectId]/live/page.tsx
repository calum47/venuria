import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { getProjectAccess } from '@/lib/projectAccess'
import { projectTitle } from '@/lib/projectTitle'
import { DEFAULT_TIMEZONE, nowMs } from '@/lib/dayOf'
import type { RawCatalog, RawObject, RawRoom } from '@/lib/seatFinder'
import type { DbProjectDay, DbTimetableBlock, DbTimetableShift } from '@/types/db'
import ViewOnlyBanner from '@/components/ViewOnlyBanner'
import LiveApp from './LiveApp'

type Params = { projectId: string }

/**
 * The live page for the day itself (migration 071), made for a phone: the schedule as guests see it, with buttons to
 * move times ("from here on, +10 min"), and quick seat changes. Guests, vendors and the run-down pick the changes up.
 */
export default async function LivePage({ params }: { params: Promise<Params> }) {
  const { projectId } = await params
  const supabase = await createClient()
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
  const venue = project.venues as unknown as { name: string; timezone: string | null } | null

  const [daysRes, blocksRes, shiftsRes, rsvpRes, guestsRes, assignRes, objectsRes, roomsRes] = await Promise.all([
    supabase.from('project_days').select('*').eq('project_id', projectId).order('day_date').order('position'),
    supabase.from('timetable_blocks').select('*').eq('project_id', projectId).order('start_min'),
    supabase.from('timetable_shifts').select('*').eq('project_id', projectId).order('created_at'),
    supabase.from('project_rsvp').select('token, enabled, day_of_mode').eq('project_id', projectId).maybeSingle(),
    supabase.from('guests').select('id, name, rsvp_status, invitation_status').eq('project_id', projectId).order('name'),
    supabase.from('seat_assignments').select('guest_id, layout_object_id').eq('project_id', projectId),
    supabase.from('layout_objects').select('id, room_id, catalog_item_id, position_x_cm, position_y_cm, rotation_deg, extra_data').eq('project_id', projectId),
    project.venue_id
      ? supabase.from('rooms').select('id, name, floor_polygon, bounding_box_width_cm, bounding_box_depth_cm').eq('venue_id', project.venue_id)
      : Promise.resolve({ data: [], error: null }),
  ])
  const objects = (objectsRes.data ?? []) as RawObject[]
  const catalogIds = [...new Set(objects.map((o) => o.catalog_item_id))]
  const { data: catalogRows } = catalogIds.length
    ? await supabase.from('catalog_items').select('id, name, category, width_cm, depth_cm').in('id', catalogIds)
    : { data: [] }
  const catalog: RawCatalog = Object.fromEntries((catalogRows ?? []).map((c) => [c.id, c]))
  const rooms: RawRoom[] = ((roomsRes.data ?? []) as { id: string; name: string; floor_polygon: { x: number; y: number }[] | null; bounding_box_width_cm: number; bounding_box_depth_cm: number }[]).map((r) => ({
    id: r.id,
    name: r.name,
    polygon: Array.isArray(r.floor_polygon) ? r.floor_polygon : [],
    widthCm: r.bounding_box_width_cm,
    depthCm: r.bounding_box_depth_cm,
  }))
  const t = await getTranslations('DayOf')
  const title = projectTitle(project.couple_names, venue?.name ?? '')
  const loadError = daysRes.error ?? blocksRes.error ?? shiftsRes.error ?? guestsRes.error ?? assignRes.error ?? objectsRes.error

  return (
    <main className="px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl 3xl:max-w-[100rem] space-y-5">
        <div>
          <Link href={`/planner/projects/${projectId}`} className="text-sm text-gray-500 hover:text-gray-900">← {title}</Link>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-gray-900">{t('pageTitle')}</h1>
          <p className="mt-0.5 text-sm text-gray-500">{t('pageSubtitle')}</p>
        </div>
        {loadError && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError.message}</p>}
        {access === 'view' && <ViewOnlyBanner />}
        <LiveApp
          projectId={projectId}
          canEdit={access === 'edit'}
          timezone={venue?.timezone || DEFAULT_TIMEZONE}
          rsvpToken={rsvpRes.data?.enabled ? (rsvpRes.data.token as string) : null}
          days={((daysRes.data ?? []) as DbProjectDay[]).filter((d) => !!d.day_date)}
          initialBlocks={(blocksRes.data ?? []) as DbTimetableBlock[]}
          initialShifts={(shiftsRes.data ?? []) as DbTimetableShift[]}
          guests={((guestsRes.data ?? []) as { id: string; name: string; rsvp_status: string | null; invitation_status: string }[]).filter((g) => g.invitation_status !== 'rejected')}
          initialAssignments={(assignRes.data ?? []) as { guest_id: string; layout_object_id: string }[]}
          objects={objects}
          catalog={catalog}
          rooms={rooms}
          serverNow={nowMs()}
        />
      </div>
    </main>
  )
}
