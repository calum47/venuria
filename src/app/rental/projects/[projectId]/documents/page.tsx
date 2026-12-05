import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import type { DbProjectDocument, DbThreadNote, DbVendorThread } from '@/types/db'
import { loadVendorProjectOnce } from '../loadVendorProject'
import VendorDocuments from './VendorDocuments'

/** The vendor's side of the document exchange: its request threads, notes chat, and files shared both ways. RLS limits it to the vendor's own company's threads and documents shared with it. */
export default async function VendorDocumentsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params
  const t = await getTranslations('VendorDocs')
  const supabase = await createClient()
  const vendorProject = await loadVendorProjectOnce(projectId)
  if (!vendorProject) return null // the layout already says there is no access
  const { ctx } = vendorProject
  const [{ data: teamRow }, { data: threads }, { data: documents }, { data: notes }] = await Promise.all([
    supabase.from('projects').select('team_id').eq('id', projectId).maybeSingle(),
    supabase.from('project_vendor_threads').select('id, project_id, rental_company_id, title, quantity').eq('project_id', projectId).order('created_at'),
    supabase.from('project_documents').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
    supabase.from('project_thread_notes').select('id, thread_id, side, kind, decision, author_name, body, document_id, created_at').eq('project_id', projectId).order('created_at'),
  ])

  return (
      <main className="px-4 sm:px-6 py-6">
        <div className="mx-auto max-w-3xl space-y-5">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900">{t('title')}</h1>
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
  )
}
