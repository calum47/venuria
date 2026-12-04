import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getProjectAccess } from '@/lib/projectAccess'

/** Standard documents saved per vendor (migration 091). Server-only: the library files are read by the service role. */
export type LibraryDoc = {
  id: string
  team_id: string
  vendor_id: string
  label: string
  kind: string
  storage_path: string
  size_bytes: number
  auto_add: boolean
  auto_since: string | null
  created_at: string
}

export const LIBRARY_COLUMNS = 'id, team_id, vendor_id, label, kind, storage_path, size_bytes, auto_add, auto_since, created_at'
const BUCKET = 'project-documents'

const norm = (s: string | null | undefined) => (s ?? '').trim().toLowerCase()
const extOf = (path: string) => (path.includes('.') ? path.slice(path.lastIndexOf('.') + 1) : 'pdf')

/**
 * Copies library documents into one project's Contracts & other documents, tagged to the vendor and hidden from the
 * couple. A document the project already has (same vendor and same name) is skipped. The caller must have checked that
 * the signed-in planner can edit the project; `supabase` is their own client, so the row insert follows project RLS.
 * Returns how many were added.
 */
export async function copyLibraryDocsToProject(
  supabase: SupabaseClient,
  projectId: string,
  teamId: string,
  vendorName: string,
  docs: LibraryDoc[],
): Promise<number> {
  if (docs.length === 0) return 0
  const { data: existing } = await supabase.from('project_documents').select('vendor_name, label').eq('project_id', projectId)
  const have = new Set((existing ?? []).map((d) => `${norm(d.vendor_name)}|${norm(d.label)}`))
  const admin = createAdminClient()
  let added = 0
  for (const doc of docs) {
    if (have.has(`${norm(vendorName)}|${norm(doc.label)}`)) continue
    const dest = `${teamId}/${projectId}/${crypto.randomUUID()}.${extOf(doc.storage_path)}`
    const { error: copyErr } = await admin.storage.from(BUCKET).copy(doc.storage_path, dest)
    if (copyErr) continue
    const { error } = await supabase.from('project_documents').insert({
      project_id: projectId,
      vendor_name: vendorName,
      kind: doc.kind,
      label: doc.label,
      storage_path: dest,
      size_bytes: doc.size_bytes,
    })
    if (error) {
      await admin.storage.from(BUCKET).remove([dest])
      continue
    }
    have.add(`${norm(vendorName)}|${norm(doc.label)}`)
    added++
  }
  return added
}

/**
 * Adds the "auto upload" documents of every vendor on this project that was linked to it after the document's auto
 * switch was turned on. Safe to call repeatedly: documents already in the project are skipped. Failures never throw.
 */
export async function autoApplyLibraryDocs(supabase: SupabaseClient, projectId: string, teamId: string): Promise<void> {
  try {
    if ((await getProjectAccess(supabase, projectId)) !== 'edit') return
    const admin = createAdminClient()
    const { data: docs } = await admin.from('team_vendor_documents').select(LIBRARY_COLUMNS).eq('team_id', teamId).eq('auto_add', true)
    const auto = (docs ?? []) as LibraryDoc[]
    if (auto.length === 0) return
    // The caller's own client: RLS limits the links to projects they can see, and team_vendors to their team.
    const [{ data: links }, { data: vendors }] = await Promise.all([
      supabase.rpc('team_vendor_links'),
      supabase.from('team_vendors').select('id, name').eq('team_id', teamId),
    ])
    const linkedAt = new Map(
      ((links ?? []) as { vendor_id: string; project_id: string; linked_at: string }[])
        .filter((l) => l.project_id === projectId)
        .map((l) => [l.vendor_id, l.linked_at]),
    )
    const names = new Map((vendors ?? []).map((v) => [v.id as string, v.name as string]))
    const byVendor = new Map<string, LibraryDoc[]>()
    for (const d of auto) {
      const at = linkedAt.get(d.vendor_id)
      if (!at || !d.auto_since || new Date(at) < new Date(d.auto_since)) continue
      byVendor.set(d.vendor_id, [...(byVendor.get(d.vendor_id) ?? []), d])
    }
    for (const [vendorId, list] of byVendor) {
      const name = names.get(vendorId)
      if (name) await copyLibraryDocsToProject(supabase, projectId, teamId, name, list)
    }
  } catch (e) {
    console.error('Could not add the vendor library documents:', e)
  }
}

/** Copies a project document's file into the library folder of a vendor; returns the new path. */
export async function copyIntoLibrary(teamId: string, vendorId: string, fromPath: string): Promise<{ path: string } | { error: string }> {
  const path = `${teamId}/library/${vendorId}/${crypto.randomUUID()}.${extOf(fromPath)}`
  const { error } = await createAdminClient().storage.from(BUCKET).copy(fromPath, path)
  return error ? { error: error.message } : { path }
}

export async function removeLibraryObject(path: string): Promise<void> {
  await createAdminClient().storage.from(BUCKET).remove([path])
}

export async function signLibraryUrl(path: string): Promise<string | null> {
  const { data } = await createAdminClient().storage.from(BUCKET).createSignedUrl(path, 120)
  return data?.signedUrl ?? null
}

/** A signed upload slot in a vendor's library folder (the file goes straight from the browser to storage). */
export async function signLibraryUpload(teamId: string, vendorId: string, ext: string): Promise<{ path: string; token: string } | null> {
  const path = `${teamId}/library/${vendorId}/${crypto.randomUUID()}.${ext}`
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUploadUrl(path)
  return error || !data ? null : { path, token: data.token }
}

/** Size of an uploaded library file, read from storage (never trusted from the browser). */
export async function libraryObjectSize(path: string): Promise<number | null> {
  const slash = path.lastIndexOf('/')
  const { data } = await createAdminClient().storage.from(BUCKET).list(path.slice(0, slash), { search: path.slice(slash + 1), limit: 1 })
  const size = (data?.[0]?.metadata as { size?: number } | undefined)?.size
  return typeof size === 'number' ? size : null
}
