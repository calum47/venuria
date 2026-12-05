import SectionTabs, { vendorTimetableTabs } from '@/components/project/SectionTabs'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { projectTitle } from '@/lib/projectTitle'
import type { DbProjectDay, DbTeamVendor, DbTimetableBlock, DbTimetableParticipant, DbTimetableShift } from '@/types/db'
import RundownApp from '@/app/planner/projects/[projectId]/rundown/RundownApp'
import LiveShiftBanner from '@/components/timetable/LiveShiftBanner'
import ViewOnlyBanner from '@/components/ViewOnlyBanner'
import { loadVendorProjectOnce } from '../loadVendorProject'

/** The run-down list, read-only, for a vendor added to the project. Printable. */
export default async function VendorRundownPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const t = await getTranslations('Timetable')
  const tn = await getTranslations('ProjectNav')
  const tc = await getTranslations('Common')
  const supabase = await createClient()
  const vendorProject = await loadVendorProjectOnce(projectId)
  if (!vendorProject) return null // the layout already says there is no access
  const { project } = vendorProject
  const title = projectTitle(project.couple_names, project.venueName ?? tc('unknownVenue'))

  const [daysRes, blocksRes, shiftsRes, participantsRes] = await Promise.all([
    supabase.from('project_days').select('*').eq('project_id', projectId).order('position').order('created_at'),
    supabase.from('timetable_blocks').select('*').eq('project_id', projectId).order('start_min'),
    supabase.from('timetable_shifts').select('*').eq('project_id', projectId).order('created_at'),
    supabase.from('timetable_participants').select('*').eq('project_id', projectId).order('position'),
  ])
  const vendorIds = [...new Set((blocksRes.data ?? []).map((b) => b.vendor_id as string | null).filter((x): x is string => !!x))]
  const vendorsRes = vendorIds.length > 0 ? await supabase.from('team_vendors').select('*').in('id', vendorIds).order('name') : { data: [], error: null }
  const loadError = daysRes.error ?? blocksRes.error ?? vendorsRes.error

  return (
      <main className="px-4 py-6 sm:px-6 print:p-0">
        <div className="max-w-4xl 3xl:max-w-[80rem] mx-auto space-y-6">
          <SectionTabs label={t('pageTitle')} tabs={vendorTimetableTabs(projectId, 'rundown', tn)} className="print:hidden" />
          <div className="print:hidden">
            <h1 className="text-2xl font-semibold text-gray-900">{t('rundownTitle')}</h1>
            <p className="text-sm text-gray-500 mt-0.5">{t('timesFromTimetable')}</p>
          </div>
          {loadError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 print:hidden">{t('loadError', { message: loadError.message })}</p>
          )}
          <ViewOnlyBanner />
          <LiveShiftBanner days={(daysRes.data ?? []) as DbProjectDay[]} shifts={(shiftsRes.data ?? []) as DbTimetableShift[]} applied={true} />
          <RundownApp
            shifts={(shiftsRes.data ?? []) as DbTimetableShift[]}
            readOnly
            projectId={projectId}
            title={title}
            eventDate={project.event_date}
            days={(daysRes.data ?? []) as DbProjectDay[]}
            initialBlocks={(blocksRes.data ?? []) as DbTimetableBlock[]}
          participants={(participantsRes.data ?? []) as DbTimetableParticipant[]}
            vendors={(vendorsRes.data ?? []) as DbTeamVendor[]}
            timetableHref={`/rental/projects/${projectId}/timetable`}
          />
        </div>
      </main>
  )
}
