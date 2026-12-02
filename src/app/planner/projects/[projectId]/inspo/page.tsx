import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { notFound, redirect } from 'next/navigation'
import { projectTitle } from '@/lib/projectTitle'
import { getProjectAccess } from '@/lib/projectAccess'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { INSPO_BUCKET, type InspoItem } from '@/lib/inspo'
import InspoPlanner from './InspoPlanner'

type Params = { projectId: string }

/** Inspo board: every planner on the team's project can view it; those assigned to it (or Leads/Managers) can add and remove pictures. */
export default async function InspoPage({ params }: { params: Promise<Params> }) {
  const { projectId } = await params
  const supabase = await createClient()
  const t = await getTranslations('Inspo')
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

  const { data: project } = await supabase.from('projects').select('id, team_id, couple_names, venues(name)').eq('id', projectId).maybeSingle()
  if (!project) notFound()
  const { data: rows, error } = await supabase
    .from('inspo_images')
    .select('id, storage_path, uploaded_by_couple')
    .eq('project_id', projectId)
    .order('created_at')
  const list = (rows ?? []) as { id: string; storage_path: string; uploaded_by_couple: boolean }[]
  const signed = list.length ? await supabase.storage.from(INSPO_BUCKET).createSignedUrls(list.map((r) => r.storage_path), 3600) : { data: [] }
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]))
  const canEdit = access === 'edit'
  const initial: InspoItem[] = list.map((r) => ({ id: r.id, url: urls.get(r.storage_path) ?? '', path: r.storage_path, byCouple: r.uploaded_by_couple, canDelete: canEdit }))
  const venueName = (project.venues as unknown as { name: string } | null)?.name ?? (await getTranslations('Common'))('unknownVenue')
  const title = projectTitle(project.couple_names, venueName)

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="max-w-6xl 3xl:max-w-[100rem] mx-auto space-y-5">
        <div>
          <Link href={`/planner/projects/${projectId}`} className="text-sm text-gray-500 hover:text-gray-900">← {title}</Link>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-gray-900">{t('title')}</h1>
          <p className="mt-1 text-sm text-gray-500">{t('hint')}</p>
        </div>
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{t('loadError')}</p>}
        <InspoPlanner teamId={project.team_id as string} projectId={projectId} canEdit={canEdit} initial={initial} />
      </div>
    </main>
  )
}
