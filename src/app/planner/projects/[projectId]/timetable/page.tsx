import SectionTabs, { timetableTabs } from '@/components/project/SectionTabs'
import {  getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import type { DbProjectDay, DbTeamCategory, DbTeamVendor, DbTimetableBlock, DbTimetableParticipant, DbTimetableShift } from '@/types/db'
import TimetableApp from './TimetableApp'
import { getProjectAccessCached } from '@/lib/projectHeader'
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
  const tn = await getTranslations('ProjectNav')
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
  const access = await getProjectAccessCached(projectId)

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

  return (
    <main className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="max-w-6xl 3xl:max-w-[100rem] mx-auto space-y-5">
        <h1 className="sr-only">{t('pageTitle')}</h1>
        <SectionTabs label={t('pageTitle')} tabs={timetableTabs(projectId, 'grid', tn)} />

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
