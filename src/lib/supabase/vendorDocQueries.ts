import { supabase } from '@/lib/supabase/client'
import { uploadDocumentObject } from '@/lib/supabase/paymentQueries'
import type { Tr } from '@/i18n/types'

export type VendorUpload = {
  teamId: string
  projectId: string
  file: File
  kind: 'quote' | 'contract_draft' | 'invoice' | 'other'
  label: string
  threadId: string | null
  /** Set to upload the next version of one of the vendor's own documents (name, type and thread are inherited). */
  versionGroupId: string | null
}

/**
 * A vendor uploads a file and registers it (migration 062). The file goes to the private bucket first
 * (the storage policy only allows the folder of a project the vendor is tagged on); the database function
 * then checks the file was uploaded by this very login and creates the row, shared with the planner.
 * Vendors cannot delete, so a failed registration leaves one harmless orphan file.
 */
export async function uploadVendorDocument(u: VendorUpload, t: Tr): Promise<void> {
  const path = await uploadDocumentObject(u.teamId, u.projectId, u.file, t)
  const { error } = await supabase.rpc('vendor_register_document', {
    p_project: u.projectId,
    p_thread: u.threadId,
    p_kind: u.kind,
    p_label: u.label,
    p_path: path,
    p_size: u.file.size,
    p_group: u.versionGroupId,
  })
  if (error) throw error
}
