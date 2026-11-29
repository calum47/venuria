import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { projectTitle } from '@/lib/projectTitle'
import VendorShell from '@/components/vendor/VendorShell'
import type { DbProjectDocument, DbThreadNote, DbVendorThread } from '@/types/db'
import { loadVendorProject } from '../loadVendorProject'
import VendorDocuments from './VendorDocuments'

/**
 * The vendor's side of the document exchange (migration 062): its request threads on this project, the notes
 * chat, the files the planner shared with it and the ones it sent. Row-level security does the filtering: a
 * vendor only gets threads of its own company, and documents tagged to it AND shared with it.
 */
export default async function VendorDocumentsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const t = await getTranslations('VendorDocs')
  const tv = await getTranslations('VendorProjects')
  const tc = await getTranslations('Common')
  const supabase = await createClient()
  const v = await loadVendorProject(supabase, projectId)
  if (!v) {
    return (
      <main className="min-h-screen bg-gray-50 p-8">
        <p className="text-sm text-gray-500">{tv('noAccess')}</p>
      </main>
    )
  }
  const { ctx, project } = v
  const [{ data: teamRow }, { data: threads }, { data: documents }, { data: notes }] = await Promise.all([
    supabase.from('projects').select('team_id').eq('id', projectId).maybeSingle(),
    supabase.from('project_vendor_threads').select('id, project_id, rental_company_id, title, quantity').eq('project_id', projectId).order('created_at'),
    supabase.from('project_documents').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
    supabase.from('project_thread_notes').select('id, thread_id, side, kind, decision, author_name, body, document_id, created_at').eq('project_id', projectId).order('created_at'),
  ])
  const title = projectTitle(project.couple_names, project.venueName ?? tc('unknownVenue'))

  return (
    <VendorShell ctx={ctx}>
      <main className="px-4 sm:px-6 py-10">
        <div className="mx-auto max-w-3xl space-y-5">
          <div>
            <Link href={`/rental/projects/${projectId}`} className="text-sm text-gray-500 hover:text-gray-900">← {title}</Link>
            <h1 className="mt-2 text-3xl font-semibold text-gray-900">{t('title')}</h1>
            <p className="mt-1 text-sm text-gray-500">{t('subtitle')}</p>
            <details className="group mt-2 text-xs text-gray-500">
              <summary className="cursor-pointer select-none hover:text-gray-800">ⓘ {t('howItWorks')}</summary>
              <p className="mt-1.5 max-w-xl leading-relaxed">{t('intro')}</p>
            </details>
          </div>
          <VendorDocuments
            projectId={projectId}
            teamId={(teamRow?.team_id as string | undefined) ?? ''}
            companyName={ctx.companyName}
            threads={(threads ?? []) as DbVendorThread[]}
            documents={(documents ?? []) as DbProjectDocument[]}
            notes={(notes ?? []) as DbThreadNote[]}
          />
        </div>
      </main>
    </VendorShell>
  )
}
