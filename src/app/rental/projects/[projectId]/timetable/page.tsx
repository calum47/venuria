import SectionTabs, { vendorTimetableTabs } from '@/components/project/SectionTabs'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import type { DbProjectDay, DbTeamVendor, DbTimetableBlock, DbTimetableShift } from '@/types/db'
import TimetableApp from '@/app/planner/projects/[projectId]/timetable/TimetableApp'
import LiveShiftBanner from '@/components/timetable/LiveShiftBanner'
import ViewOnlyBanner from '@/components/ViewOnlyBanner'
import { loadVendorProjectOnce } from '../loadVendorProject'

/** The whole day's timetable, read-only, for a vendor added to the project. */
export default async function VendorTimetablePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const t = await getTranslations('Timetable')
  const tn = await getTranslations('ProjectNav')
  const supabase = await createClient()
  const vendorProject = await loadVendorProjectOnce(projectId)
  if (!vendorProject) return null // the layout already says there is no access
  const { project } = vendorProject

  const [daysRes, blocksRes, shiftsRes] = await Promise.all([
    supabase.from('project_days').select('*').eq('project_id', projectId).order('position').order('created_at'),
    supabase.from('timetable_blocks').select('*').eq('project_id', projectId).order('start_min'),
    supabase.from('timetable_shifts').select('*').eq('project_id', projectId).order('created_at'),
  ])
  const vendorIds = [...new Set((blocksRes.data ?? []).map((b) => b.vendor_id as string | null).filter((x): x is string => !!x))]
  const vendorsRes = vendorIds.length > 0 ? await supabase.from('team_vendors').select('*').in('id', vendorIds).order('name') : { data: [], error: null }
  const loadError = daysRes.error ?? blocksRes.error ?? vendorsRes.error

  return (
      <main className="px-4 py-6 sm:px-6">
        <div className="max-w-6xl 3xl:max-w-[100rem] mx-auto space-y-6">
          {/* Same tabs as the planner's Timetable, without Live day. */}
          <h1 className="sr-only">{t('pageTitle')}</h1>
          <SectionTabs label={t('pageTitle')} tabs={vendorTimetableTabs(projectId, 'grid', tn)} />
          {loadError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{t('loadError', { message: loadError.message })}</p>
          )}
          <ViewOnlyBanner />
          <LiveShiftBanner days={(daysRes.data ?? []) as DbProjectDay[]} shifts={(shiftsRes.data ?? []) as DbTimetableShift[]} applied={true} />
          <TimetableApp
            shifts={(shiftsRes.data ?? []) as DbTimetableShift[]}
            readOnly
            laneOrder={project.laneOrder}
            projectId={projectId}
            teamId=""
            eventDate={project.event_date}
            initialDays={(daysRes.data ?? []) as DbProjectDay[]}
            initialBlocks={(blocksRes.data ?? []) as DbTimetableBlock[]}
            initialVendors={(vendorsRes.data ?? []) as DbTeamVendor[]}
          />
        </div>
      </main>
  )
}
