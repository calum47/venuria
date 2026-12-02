'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { getProjectAccess } from '@/lib/projectAccess'
import {
  LIBRARY_COLUMNS,
  copyIntoLibrary,
  copyLibraryDocsToProject,
  removeLibraryObject,
  signLibraryUrl,
  type LibraryDoc,
} from '@/lib/vendorLibraryServer'

type Result = { success: true; added?: number } | { error: string }

/** The vendor library is for Managers and Leads; Members get nothing (the table's RLS says the same). */
async function libraryContext() {
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx || ctx.planner.role === 'member') return null
  return { supabase, ctx }
}

/** "Link to Vendor": saves a project document into the library of the team vendor it is tagged to. */
export async function linkDocumentToVendor(documentId: string): Promise<Result> {
  const t = await getTranslations('VendorLibrary')
  const c = await libraryContext()
  if (!c) return { error: t('notAllowed') }
  const { supabase, ctx } = c
  const { data: doc } = await supabase
    .from('project_documents')
    .select('id, project_id, vendor_name, label, kind, storage_path, size_bytes')
    .eq('id', documentId)
    .maybeSingle()
  if (!doc) return { error: t('docNotFound') }
  if ((await getProjectAccess(supabase, doc.project_id)) !== 'edit') return { error: t('notAllowed') }
  if (doc.kind === 'receipt') return { error: t('noReceipts') }
  const { data: vendors } = await supabase.from('team_vendors').select('id, name').eq('team_id', ctx.team.id)
  const key = (doc.vendor_name ?? '').trim().toLowerCase()
  if (!key) return { error: t('noVendorMatch') }
  let vendor = (vendors ?? []).find((v) => (v.name as string).trim().toLowerCase() === key)
  if (!vendor) {
    // A name typed on the document that is not in the vendor list yet: linking adds it.
    const { data: created, error: createErr } = await supabase
      .from('team_vendors')
      .insert({ team_id: ctx.team.id, name: (doc.vendor_name ?? '').trim() })
      .select('id, name')
      .single()
    if (createErr || !created) return { error: t('couldNotSave') }
    vendor = created
  }
  const { data: dup } = await supabase.from('team_vendor_documents').select('id, label').eq('vendor_id', vendor.id)
  if ((dup ?? []).some((d) => (d.label as string).trim().toLowerCase() === doc.label.trim().toLowerCase())) {
    return { error: t('alreadyInLibrary') }
  }
  const copied = await copyIntoLibrary(ctx.team.id, vendor.id as string, doc.storage_path)
  if ('error' in copied) return { error: t('couldNotSave') }
  const { error } = await supabase.from('team_vendor_documents').insert({
    team_id: ctx.team.id,
    vendor_id: vendor.id,
    label: doc.label,
    kind: doc.kind,
    storage_path: copied.path,
    size_bytes: doc.size_bytes,
  })
  if (error) {
    await removeLibraryObject(copied.path)
    return { error: t('couldNotSave') }
  }
  revalidatePath('/planner/vendors', 'layout')
  return { success: true }
}

export async function setLibraryAutoAdd(docId: string, on: boolean): Promise<Result> {
  const t = await getTranslations('VendorLibrary')
  const c = await libraryContext()
  if (!c) return { error: t('notAllowed') }
  const { data, error } = await c.supabase
    .from('team_vendor_documents')
    .update({ auto_add: on, auto_since: on ? new Date().toISOString() : null })
    .eq('id', docId)
    .select('id')
  if (error || !data?.length) return { error: t('couldNotSave') }
  revalidatePath('/planner/vendors', 'layout')
  return { success: true }
}

/** Copies library documents into the chosen projects (skipping what is already there by vendor + name). */
export async function addLibraryDocsToProjects(docIds: string[], projectIds: string[]): Promise<Result> {
  const t = await getTranslations('VendorLibrary')
  const c = await libraryContext()
  if (!c) return { error: t('notAllowed') }
  const { supabase, ctx } = c
  const { data: docs } = await supabase.from('team_vendor_documents').select(LIBRARY_COLUMNS).in('id', docIds)
  const list = (docs ?? []) as LibraryDoc[]
  if (list.length === 0) return { error: t('docNotFound') }
  const { data: vendors } = await supabase.from('team_vendors').select('id, name').in('id', [...new Set(list.map((d) => d.vendor_id))])
  const names = new Map((vendors ?? []).map((v) => [v.id as string, v.name as string]))
  let added = 0
  for (const projectId of projectIds) {
    if ((await getProjectAccess(supabase, projectId)) !== 'edit') continue
    for (const vendorId of names.keys()) {
      added += await copyLibraryDocsToProject(supabase, projectId, ctx.team.id, names.get(vendorId)!, list.filter((d) => d.vendor_id === vendorId))
    }
    revalidatePath(`/planner/projects/${projectId}/payments`)
  }
  revalidatePath('/planner/vendors', 'layout')
  return { success: true, added }
}

export async function deleteLibraryDoc(docId: string): Promise<Result> {
  const t = await getTranslations('VendorLibrary')
  const c = await libraryContext()
  if (!c) return { error: t('notAllowed') }
  const { data, error } = await c.supabase.from('team_vendor_documents').delete().eq('id', docId).select('storage_path')
  if (error || !data?.length) return { error: t('couldNotSave') }
  await removeLibraryObject(data[0].storage_path as string)
  revalidatePath('/planner/vendors', 'layout')
  return { success: true }
}

export async function openLibraryDoc(docId: string): Promise<{ url: string } | { error: string }> {
  const t = await getTranslations('VendorLibrary')
  const c = await libraryContext()
  if (!c) return { error: t('notAllowed') }
  const { data } = await c.supabase.from('team_vendor_documents').select('storage_path').eq('id', docId).maybeSingle()
  const url = data ? await signLibraryUrl(data.storage_path as string) : null
  return url ? { url } : { error: t('docNotFound') }
}
