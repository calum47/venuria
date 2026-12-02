import { projectTitle } from '@/lib/projectTitle'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { formatDate } from '@/lib/projectDates'
import type { DbProjectDay, DbTeamCategory, DbTeamVendor, DbTimetableBlock, DbTimetableParticipant, DbTimetableShift } from '@/types/db'
import TimetableApp from './TimetableApp'
import { getProjectAccess } from '@/lib/projectAccess'
import LiveShiftBanner from '@/components/timetable/LiveShiftBanner'
import ViewOnlyBanner from '@/components/ViewOnlyBanner'

type Params = { projectId: string }

/**
 * Timetable (migration 019): one hourly calendar per event day. This is the
 * single source of truth for time — the Run-Down list reads from it.
 */
export default async function TimetablePage({ params }: { params: Promise<Params> }) {
  const { projectId } = await params
  const supabase = await createClient()
  const t = await getTranslations('Timetable')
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
    .select('id, event_date, couple_names, timetable_lane_order, venues(name)')
    .eq('id', projectId)
    .maybeSingle()
  if (!project) notFound()
  const access = await getProjectAccess(supabase, projectId)

  const [daysRes, blocksRes, vendorsRes, shiftsRes, categoriesRes, participantsRes, guestsRes, teamRes] = await Promise.all([
    supabase.from('project_days').select('*').eq('project_id', projectId).order('position').order('created_at'),
    supabase.from('timetable_blocks').select('*').eq('project_id', projectId).order('start_min'),
    supabase.from('team_vendors').select('*').eq('team_id', ctx.team.id).order('name'),
    supabase.from('timetable_shifts').select('*').eq('project_id', projectId).order('created_at'),
    supabase.from('team_categories').select('*').eq('team_id', ctx.team.id).order('sort_order').order('name'),
    supabase.from('timetable_participants').select('*').eq('project_id', projectId).order('position'),
    access === 'view' ? Promise.resolve({ data: [], error: null }) : supabase.from('guests').select('id, name, couple_role').eq('project_id', projectId).order('name'),
    access === 'view' ? Promise.resolve({ data: [] }) : supabase.from('planners').select('id, name').eq('team_id', ctx.team.id).order('name'),
  ])
  // couple_role (migration 090) may not exist yet on the live database: fall back to plain guests.
  let guestRows = (guestsRes.data ?? []) as { id: string; name: string; couple_role?: 'bride' | 'groom' | null }[]
  if (access !== 'view' && guestsRes.error) {
    const { data } = await supabase.from('guests').select('id, name').eq('project_id', projectId).order('name')
    guestRows = (data ?? []) as typeof guestRows
  }
  const loadError = daysRes.error ?? blocksRes.error ?? vendorsRes.error
  const venueName = (project.venues as unknown as { name: string } | null)?.name ?? (await getTranslations('Common'))('unknownVenue')
  const title = projectTitle(project.couple_names, venueName)

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="max-w-6xl 3xl:max-w-[100rem] mx-auto space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <Link href={`/planner/projects/${projectId}`} className="text-sm text-gray-500 hover:text-gray-900">← {title}</Link>
            <h1 className="mt-2 text-3xl font-semibold text-gray-900">{t('pageTitle')}</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {venueName}
              {project.event_date ? ` · ${formatDate(project.event_date, locale)}` : ''} · {t('teamOnly')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/planner/projects/${projectId}/live`} className="rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-sm text-brand-800 hover:bg-brand-100">
              {t('openLive')}
            </Link>
            <Link href={`/planner/projects/${projectId}/rundown`} className="rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-sm text-gray-600 hover:bg-gray-50">
              {t('openRundown')}
            </Link>
          </div>
        </div>

        {loadError && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {t('loadError', { message: loadError.message })}
          </p>
        )}

        {access === 'view' && <ViewOnlyBanner />}
        <LiveShiftBanner days={(daysRes.data ?? []) as DbProjectDay[]} shifts={(shiftsRes.data ?? []) as DbTimetableShift[]} applied={false} />
        <TimetableApp
          shifts={(shiftsRes.data ?? []) as DbTimetableShift[]}
          readOnly={access === 'view'}
          laneOrder={(project.timetable_lane_order as string[] | null) ?? []}
          projectId={projectId}
          teamId={ctx.team.id}
          eventDate={project.event_date}
          initialDays={(daysRes.data ?? []) as DbProjectDay[]}
          initialBlocks={(blocksRes.data ?? []) as DbTimetableBlock[]}
          initialVendors={(vendorsRes.data ?? []) as DbTeamVendor[]}
          categories={(categoriesRes.data ?? []) as DbTeamCategory[]}
          initialParticipants={(participantsRes.data ?? []) as DbTimetableParticipant[]}
          guestOptions={guestRows}
          teamOptions={(teamRes.data ?? []) as { id: string; name: string }[]}
        />
      </div>
    </main>
  )
}
