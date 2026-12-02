import type { Tr } from '@/i18n/types'
import { supabase } from './client'
import type { DbDocumentKind, DbProjectDocument, DbProjectPayment, DbUserPaymentLabel } from '@/types/db'
import { DOCUMENTS_BUCKET, detectAttachment, partLabel } from '@/lib/payments'
import type { ExtractionResult } from '@/lib/pdfPayments'

// Payment tracker data access (migration 015). Browser client, like
// stockQueries — RLS (planner_can_access_project) is the real gate; nothing
// here is trusted for security.

export type PaymentInput = {
  vendorName: string
  label: string
  amount: number
  dueDate: string
  notes: string | null
}

export async function createPayment(projectId: string, input: PaymentInput): Promise<DbProjectPayment> {
  const { data, error } = await supabase
    .from('project_payments')
    .insert({
      project_id: projectId,
      vendor_name: input.vendorName,
      label: input.label,
      amount: input.amount,
      due_date: input.dueDate,
      notes: input.notes,
    })
    .select('*')
    .single()
  if (error) throw error
  return data as DbProjectPayment
}

/** Several payments in ONE insert, so they are all saved or none are (used by "Add from PDF"). */
export async function createPayments(projectId: string, inputs: PaymentInput[]): Promise<DbProjectPayment[]> {
  const { data, error } = await supabase
    .from('project_payments')
    .insert(
      inputs.map((input) => ({
        project_id: projectId,
        vendor_name: input.vendorName,
        label: input.label,
        amount: input.amount,
        due_date: input.dueDate,
        notes: input.notes,
      })),
    )
    .select('*')
  if (error) throw error
  return (data ?? []) as DbProjectPayment[]
}

export async function updatePayment(id: string, input: PaymentInput): Promise<DbProjectPayment> {
  const { data, error } = await supabase
    .from('project_payments')
    .update({
      vendor_name: input.vendorName,
      label: input.label,
      amount: input.amount,
      due_date: input.dueDate,
      notes: input.notes,
    })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as DbProjectPayment
}

/** One instalment of a split payment. */
export type PaymentPart = { amount: number; dueDate: string; notes?: string | null }

/**
 * Splits an unpaid payment into several (migration-free: only existing columns). The first part keeps
 * the original row (its documents, couple visibility and history stay with it); the others are new rows
 * with the same vendor and visibility; each part has its own notes. Labels get "(1/3)" style suffixes. The new rows go in
 * first and are removed again if updating the original fails, so a failure never leaves a half split.
 */
export async function splitPayment(p: DbProjectPayment, parts: PaymentPart[]): Promise<DbProjectPayment[]> {
  const name = (i: number) => partLabel(p.label, i, parts.length)
  const { data: created, error } = await supabase
    .from('project_payments')
    .insert(
      parts.slice(1).map((part, i) => ({
        project_id: p.project_id,
        vendor_name: p.vendor_name,
        vendor_id: p.vendor_id,
        label: name(i + 1),
        amount: part.amount,
        due_date: part.dueDate,
        notes: part.notes ?? null,
        visible_to_couple: p.visible_to_couple ?? false,
      })),
    )
    .select('*')
  if (error) throw error
  const { data: first, error: updErr } = await supabase
    .from('project_payments')
    .update({ amount: parts[0].amount, due_date: parts[0].dueDate, label: name(0), notes: parts[0].notes ?? null })
    .eq('id', p.id)
    .select('*')
    .single()
  if (updErr) {
    await supabase.from('project_payments').delete().in('id', (created ?? []).map((c) => c.id))
    throw updErr
  }
  return [first as DbProjectPayment, ...((created ?? []) as DbProjectPayment[])]
}

/** The signed-in user's saved "For" options, A–Z (migration 084). RLS returns only their own rows. */
export async function listPaymentLabels(): Promise<DbUserPaymentLabel[]> {
  const { data, error } = await supabase.from('user_payment_labels').select('*').order('label')
  if (error) throw error
  return (data ?? []) as DbUserPaymentLabel[]
}

export async function addPaymentLabel(label: string): Promise<DbUserPaymentLabel> {
  const { data, error } = await supabase.from('user_payment_labels').insert({ label: label.trim() }).select('*').single()
  if (error) throw error
  return data as DbUserPaymentLabel
}

export async function deletePaymentLabel(id: string): Promise<void> {
  const { error } = await supabase.from('user_payment_labels').delete().eq('id', id)
  if (error) throw error
}

/**
 * Links this project's unlinked payments written as any of `vendorNames` to a team vendor, keeping the
 * typed text (the link trigger accepts a vendor of the same team; setting only vendor_id is not logged).
 */
export async function linkPaymentsToVendor(projectId: string, vendorNames: string[], vendorId: string): Promise<DbProjectPayment[]> {
  if (vendorNames.length === 0) return []
  const { data, error } = await supabase
    .from('project_payments')
    .update({ vendor_id: vendorId })
    .eq('project_id', projectId)
    .is('vendor_id', null)
    .in('vendor_name', vendorNames)
    .select('*')
  if (error) throw error
  return (data ?? []) as DbProjectPayment[]
}

/** Migration 078: whether the couple sees this payment / document in their area. */
export async function setVisibleToCouple(table: 'project_payments' | 'project_documents', id: string, visible: boolean): Promise<void> {
  const { error } = await supabase.from(table).update({ visible_to_couple: visible }).eq('id', id)
  if (error) throw error
}

/** paidAt = 'YYYY-MM-DD' marks it paid on that day; null marks it unpaid again. */
export async function setPaymentPaid(id: string, paidAt: string | null): Promise<DbProjectPayment> {
  const { data, error } = await supabase
    .from('project_payments')
    .update({ paid_at: paidAt })
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return data as DbProjectPayment
}

/** Deleting a payment keeps its documents (FK nulls payment_id); the caller should re-point them in local state. */
export async function deletePayment(id: string): Promise<void> {
  const { error } = await supabase.from('project_payments').delete().eq('id', id)
  if (error) throw error
}

export type DocumentUpload = {
  teamId: string
  projectId: string
  file: File
  kind: DbDocumentKind
  label: string
  vendorName: string | null
  paymentId: string | null
  /** Set both to upload a new version of an existing document (migration 021). Omit for a brand-new document. */
  versionGroupId?: string
  version?: number
  /** Tag the document to a Venuria vendor (and optionally a thread / share it with them). Migration 061. */
  rentalCompanyId?: string | null
  threadId?: string | null
  sharedWithVendor?: boolean
}

/** Uploads to the private bucket, then inserts the row; if the insert fails the upload is removed. Path: {team_id}/{project_id}/{uuid}.pdf (storage policy and a CHECK rely on it). */
/** `t` = translator for "Pay" (error texts). */
export async function uploadProjectDocument(u: DocumentUpload, t: Tr): Promise<DbProjectDocument> {
  const path = await uploadDocumentObject(u.teamId, u.projectId, u.file, t)
  try {
    return await registerDocument({
      projectId: u.projectId,
      paymentId: u.paymentId,
      vendorName: u.vendorName,
      kind: u.kind,
      label: u.label,
      storagePath: path,
      sizeBytes: u.file.size,
      versionGroupId: u.versionGroupId,
      version: u.version,
      rentalCompanyId: u.rentalCompanyId,
      threadId: u.threadId,
      sharedWithVendor: u.sharedWithVendor,
    })
  } catch (error) {
    await removeStagedPdf(path)
    // The (group, version) unique index: someone else uploaded this version number first.
    if (typeof error === 'object' && error && 'code' in error && (error as { code?: string }).code === '23505' && u.versionGroupId) {
      throw new Error(t('errVersionConflict'))
    }
    throw error
  }
}

/** Uploads only the file; returns its path {team_id}/{project_id}/{uuid}.{ext}. Extension and type come from the file's bytes. */
export async function uploadDocumentObject(teamId: string, projectId: string, file: File, t: Tr): Promise<string> {
  const type = await detectAttachment(file)
  if (!type) throw new Error(t('errAttachType'))
  const path = `${teamId}/${projectId}/${crypto.randomUUID()}.${type.ext}`
  const { error } = await supabase.storage
    .from(DOCUMENTS_BUCKET)
    .upload(path, file, { contentType: type.mime, upsert: false })
  if (error) throw error
  return path
}

/** Copies an uploaded PDF in the same folder. Each document row needs its own file (unique path; deleting one deletes its file), so one PDF on several payments = one copy each. */
export async function copyPdfObject(fromPath: string): Promise<string> {
  const ext = fromPath.slice(fromPath.lastIndexOf('.') + 1)
  const to = `${fromPath.slice(0, fromPath.lastIndexOf('/'))}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(DOCUMENTS_BUCKET).copy(fromPath, to)
  if (error) throw error
  return to
}

/** Best-effort removal of an uploaded file that never got a database row (cancelled review, failed save). */
export async function removeStagedPdf(path: string): Promise<void> {
  const { error } = await supabase.storage.from(DOCUMENTS_BUCKET).remove([path])
  if (error) console.warn('Could not remove staged PDF (orphaned object):', path, error.message)
}

export type DocumentRegistration = {
  projectId: string
  paymentId: string | null
  vendorName: string | null
  kind: DbDocumentKind
  label: string
  storagePath: string
  sizeBytes: number
  versionGroupId?: string
  version?: number
  rentalCompanyId?: string | null
  threadId?: string | null
  sharedWithVendor?: boolean
}

/** Records the database row for a file that is already in the bucket. */
export async function registerDocument(d: DocumentRegistration): Promise<DbProjectDocument> {
  const { data, error } = await supabase
    .from('project_documents')
    .insert({
      project_id: d.projectId,
      payment_id: d.paymentId,
      vendor_name: d.vendorName,
      kind: d.kind,
      label: d.label,
      storage_path: d.storagePath,
      size_bytes: d.sizeBytes,
      ...(d.versionGroupId && d.version ? { version_group_id: d.versionGroupId, version: d.version } : {}),
      ...(d.rentalCompanyId ? { rental_company_id: d.rentalCompanyId } : {}),
      ...(d.threadId ? { thread_id: d.threadId } : {}),
      ...(d.sharedWithVendor ? { shared_with_vendor: true } : {}),
    })
    .select('*')
    .single()
  if (error) throw error
  return data as DbProjectDocument
}

/** Asks the server to read payment details out of an uploaded PDF. Throws an Error with a user-readable message. */
export async function extractPaymentsFromPdf(storagePath: string, t: Tr): Promise<ExtractionResult> {
  let res: Response
  try {
    res = await fetch('/api/payments/extract', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: storagePath }),
    })
  } catch {
    throw new Error(t('errReach'))
  }
  const body = (await res.json().catch(() => null)) as
    | { ok: true; currency: string | null; payments: ExtractionResult['payments'] }
    | { ok: false; message?: string }
    | null
  if (!res.ok || !body || body.ok !== true) {
    throw new Error((body && body.ok === false && body.message) || t('errReadPdf'))
  }
  return { currency: body.currency, payments: body.payments }
}

/** Row first, then file: a failure leaves a harmless orphan file, not a visible link to a missing one. */
export async function deleteProjectDocument(doc: Pick<DbProjectDocument, 'id' | 'storage_path'>): Promise<void> {
  const { error } = await supabase.from('project_documents').delete().eq('id', doc.id)
  if (error) throw error
  const { error: rmErr } = await supabase.storage.from(DOCUMENTS_BUCKET).remove([doc.storage_path])
  if (rmErr) console.warn('Document row deleted but file removal failed (orphaned object):', doc.storage_path, rmErr.message)
}

export type DocumentEdit = { label: string; kind: DbDocumentKind; vendorName: string | null; sharedWithVendor?: boolean }

/** Edits the whole document (every version) so versions never disagree on name, type or vendor. */
export async function updateDocumentGroup(groupId: string, e: DocumentEdit, t: Tr): Promise<DbProjectDocument[]> {
  const { data, error } = await supabase
    .from('project_documents')
    .update({
      label: e.label,
      kind: e.kind,
      vendor_name: e.vendorName,
      ...(e.sharedWithVendor === undefined ? {} : { shared_with_vendor: e.sharedWithVendor }),
    })
    .eq('version_group_id', groupId)
    .select('*')
  if (error) throw error
  if (!data || data.length === 0) throw new Error(t('errNotSaved'))
  return data as DbProjectDocument[]
}

/** Removes every version of a document (rows first, then the files — same order as deleteProjectDocument). */
export async function deleteDocumentGroup(groupId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('project_documents')
    .delete()
    .eq('version_group_id', groupId)
    .select('id, storage_path')
  if (error) throw error
  const rows = (data ?? []) as Pick<DbProjectDocument, 'id' | 'storage_path'>[]
  if (rows.length > 0) {
    const { error: rmErr } = await supabase.storage.from(DOCUMENTS_BUCKET).remove(rows.map((r) => r.storage_path))
    if (rmErr) console.warn('Document rows deleted but file removal failed (orphaned objects):', rmErr.message)
  }
  return rows.map((r) => r.id)
}

/** Private bucket → short-lived signed URL, minted on click rather than stored. */
export async function getDocumentUrl(storagePath: string, t: Tr): Promise<string> {
  const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).createSignedUrl(storagePath, 60)
  if (error || !data) throw error ?? new Error(t('errNoLink'))
  return data.signedUrl
}
