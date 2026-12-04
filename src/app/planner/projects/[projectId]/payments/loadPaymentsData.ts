import type { SupabaseClient } from '@supabase/supabase-js'
import { autoApplyLibraryDocs } from '@/lib/vendorLibraryServer'
import type { PlannerContext } from '@/lib/supabase/plannerContext'
import type { DbProjectDocument, DbProjectPayment, DbTeamCategory, DbTeamVendor, DbThreadNote, DbUserPaymentLabel, DbVendorThread } from '@/types/db'

/**
 * Everything PaymentsApp needs, for both of its pages: Money → Payments and Vendors (threads, proposals, documents).
 * They share one client app because documents attach to payments and payments can be read from a document.
 */
export async function loadPaymentsData(supabase: SupabaseClient, projectId: string, ctx: PlannerContext) {
  // Standard vendor documents flagged "auto upload" (vendor library) land in this project before the list is read.
  await autoApplyLibraryDocs(supabase, projectId, ctx.team.id)
  const [
    { data: payments, error: pErr },
    { data: documents, error: dErr },
    { data: vendorRows },
    { data: taggedRows },
    { data: threadRows },
    { data: noteRows },
    { data: categoryRows },
    { data: labelRows },
  ] = await Promise.all([
    supabase.from('project_payments').select('*').eq('project_id', projectId).order('due_date'),
    supabase.from('project_documents').select('*').eq('project_id', projectId).order('created_at', { ascending: false }),
    supabase.from('team_vendors').select('*').eq('team_id', ctx.team.id).order('name'),
    supabase.from('project_vendors').select('rental_company_id, rental_companies(name)').eq('project_id', projectId),
    supabase.from('project_vendor_threads').select('id, project_id, rental_company_id, title, quantity').eq('project_id', projectId).order('created_at'),
    supabase.from('project_thread_notes').select('id, thread_id, side, kind, decision, author_name, body, document_id, created_at').eq('project_id', projectId).order('created_at'),
    supabase.from('team_categories').select('*').eq('team_id', ctx.team.id).order('sort_order').order('name'),
    supabase.from('user_payment_labels').select('*').order('label'),
  ])
  const projectVendors = (taggedRows ?? [])
    .map((r) => ({ id: r.rental_company_id as string, name: (r.rental_companies as unknown as { name: string } | null)?.name ?? '' }))
    .filter((v) => v.name !== '')
    .sort((a, b) => a.name.localeCompare(b.name))
  return {
    loadError: pErr?.message ?? dErr?.message ?? null,
    projectVendors,
    props: {
      initialPaymentLabels: (labelRows ?? []) as DbUserPaymentLabel[],
      initialPayments: (payments ?? []) as DbProjectPayment[],
      initialDocuments: (documents ?? []) as DbProjectDocument[],
      vendors: (vendorRows ?? []) as DbTeamVendor[],
      categories: (categoryRows ?? []) as DbTeamCategory[],
      projectVendors,
      threads: (threadRows ?? []) as DbVendorThread[],
      notes: (noteRows ?? []) as DbThreadNote[],
    },
  }
}
