import { projectTitle } from '@/lib/projectTitle'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { getProjectAccess } from '@/lib/projectAccess'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import type { DietRow } from '@/lib/diets'
import DietsApp from './DietsApp'

type Params = { projectId: string }

/** Diet counter: guests' dietary answers read into labels by Claude on request, checked by the planner, counted for the caterer. */
export default async function DietsPage({ params }: { params: Promise<Params> }) {
  const { projectId } = await params
  const supabase = await createClient()
  const t = await getTranslations('Diets')
  const ctx = await getPlannerContext(supabase)
  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{(await getTranslations('Planner'))('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }
  const access = await getProjectAccess(supabase, projectId)
  if (access === 'none') redirect('/planner')

  const { data: project } = await supabase.from('projects').select('id, couple_names, diet_counted_at, venues(name)').eq('id', projectId).maybeSingle()
  if (!project) notFound()
  const { data: guests, error } = await supabase
    .from('guests')
    .select('id, name, dietary, rsvp_status, invitation_status, age_group, diet_ai, diet_ai_source, diet_planner, diet_planner_source')
    .eq('project_id', projectId)
    .order('name')
  const venueName = (project.venues as unknown as { name: string } | null)?.name ?? (await getTranslations('Common'))('unknownVenue')
  const title = projectTitle(project.couple_names, venueName)

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="max-w-5xl 3xl:max-w-[88rem] mx-auto space-y-5">
        <div>
          <Link href={`/planner/projects/${projectId}/guests`} className="text-sm text-gray-500 hover:text-gray-900">← {title}</Link>
          <h1 className="mt-2 text-3xl font-semibold text-gray-900">{t('pageTitle')}</h1>
          <p className="text-sm text-gray-500 mt-0.5">{t('subtitle')}</p>
        </div>
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{t('loadError', { message: error.message })}</p>}
        <DietsApp projectId={projectId} canEdit={access === 'edit'} countedAt={project.diet_counted_at as string | null} initialRows={(guests ?? []) as DietRow[]} />
      </div>
    </main>
  )
}
