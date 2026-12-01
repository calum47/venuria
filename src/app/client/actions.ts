'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCoupleContext } from '@/lib/supabase/coupleContext'
import { DOCUMENTS_BUCKET, MAX_PDF_BYTES } from '@/lib/payments'

// Every change the couple makes goes through a couple_* database function called with THEIR session:
// the function checks the project, and the activity log records the couple as the author.

type Done = { ok: true } | { ok: false; error: string }

async function couple() {
  const supabase = await createClient()
  const ctx = await getCoupleContext(supabase)
  return { supabase, ctx }
}

async function call(fn: string, args: Record<string, unknown>, paths: string[]): Promise<Done> {
  const t = await getTranslations('CoupleArea')
  const { supabase, ctx } = await couple()
  if (!ctx) return { ok: false, error: t('notSignedIn') }
  const { error } = await supabase.rpc(fn, args)
  if (error) return { ok: false, error: error.code === '42501' && /answered/i.test(error.message) ? t('cannotRemoveAnswered') : t('somethingWrong') }
  for (const p of paths) revalidatePath(p)
  return { ok: true }
}

export async function addGuest(name: string, ageGroup: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const t = await getTranslations('CoupleArea')
  if (!['adult', 'teen', 'child', 'baby'].includes(ageGroup)) ageGroup = 'adult'
  const { supabase, ctx } = await couple()
  if (!ctx) return { ok: false, error: t('notSignedIn') }
  const { data, error } = await supabase.rpc('couple_add_guest', { p_name: name, p_age: ageGroup })
  if (error || !data) return { ok: false, error: t('somethingWrong') }
  revalidatePath('/client')
  return { ok: true, id: data as string }
}

export async function removeGuest(guestId: string): Promise<Done> {
  return call('couple_remove_guest', { p_guest: guestId }, ['/client/guests', '/client'])
}

export async function setLinkSent(guestId: string, sent: boolean): Promise<Done> {
  return call('couple_set_link_sent', { p_guest: guestId, p_sent: sent }, ['/client/guests', '/client'])
}

export async function seatGuest(guestId: string, chairId: string): Promise<Done> {
  return call('couple_seat_guest', { p_guest: guestId, p_chair: chairId }, ['/client'])
}

export async function clearSeat(chairId: string): Promise<Done> {
  return call('couple_clear_seat', { p_chair: chairId }, ['/client'])
}

/** The project's seats, for the seating page to refresh after a change. */
export async function loadSeats(): Promise<{ guest_id: string; layout_object_id: string }[] | null> {
  const { ctx } = await couple()
  if (!ctx) return null
  const { data } = await createAdminClient().from('seat_assignments').select('guest_id, layout_object_id').eq('project_id', ctx.projectId)
  return data ?? null
}

const PROOF_TYPES: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

/**
 * Step 1 of a proof-of-payment upload: a one-off signed upload URL for a new file under this project, so the
 * browser sends the file straight to Storage (no size limit on the way through Venuria's server).
 */
export async function prepareProofUpload(paymentId: string, type: string, size: number): Promise<{ ok: true; path: string; token: string } | { ok: false; error: string }> {
  const t = await getTranslations('CoupleArea')
  const { ctx } = await couple()
  if (!ctx) return { ok: false, error: t('notSignedIn') }
  const ext = PROOF_TYPES[type]
  if (!ext) return { ok: false, error: t('onlyPdfOrImage') }
  if (!(size > 0) || size > MAX_PDF_BYTES) return { ok: false, error: t('fileTooBig', { max: MAX_PDF_BYTES / 1024 / 1024 }) }
  const admin = createAdminClient()
  const { data: pay } = await admin.from('project_payments').select('id').eq('id', paymentId).eq('project_id', ctx.projectId).eq('visible_to_couple', true).maybeSingle()
  if (!pay) return { ok: false, error: t('somethingWrong') }
  const { data: project } = await admin.from('projects').select('team_id').eq('id', ctx.projectId).maybeSingle()
  if (!project) return { ok: false, error: t('somethingWrong') }
  const path = `${project.team_id}/${ctx.projectId}/proof-${randomUUID()}.${ext}`
  const { data, error } = await admin.storage.from(DOCUMENTS_BUCKET).createSignedUploadUrl(path)
  if (error || !data) return { ok: false, error: t('uploadFailed') }
  return { ok: true, path, token: data.token }
}

/** Step 2: records the uploaded file on the payment (the planner gets a notification). Does not mark it paid. */
export async function registerProof(paymentId: string, path: string, size: number, label: string): Promise<Done> {
  const t = await getTranslations('CoupleArea')
  const { supabase, ctx } = await couple()
  if (!ctx) return { ok: false, error: t('notSignedIn') }
  // Only a file this flow just created: a proof-… name under this project that no document uses yet.
  if (!new RegExp(`^[0-9a-f-]{36}/${ctx.projectId}/proof-[0-9a-f-]{36}\\.(pdf|jpg|png|webp)$`).test(path)) return { ok: false, error: t('somethingWrong') }
  const admin = createAdminClient()
  const { data: used } = await admin.from('project_documents').select('id').eq('storage_path', path).maybeSingle()
  if (used) return { ok: false, error: t('somethingWrong') }
  const { error } = await supabase.rpc('couple_register_proof', { p_payment: paymentId, p_path: path, p_size: size, p_label: label })
  if (error) {
    await admin.storage.from(DOCUMENTS_BUCKET).remove([path])
    return { ok: false, error: t('somethingWrong') }
  }
  revalidatePath('/client/documents')
  revalidatePath('/client')
  return { ok: true }
}

/** A short-lived link to a document the planner shared (or the couple uploaded). */
export async function documentUrl(documentId: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const t = await getTranslations('CoupleArea')
  const { ctx } = await couple()
  if (!ctx) return { ok: false, error: t('notSignedIn') }
  const admin = createAdminClient()
  const { data: doc } = await admin
    .from('project_documents')
    .select('storage_path')
    .eq('id', documentId)
    .eq('project_id', ctx.projectId)
    .eq('visible_to_couple', true)
    .maybeSingle()
  if (!doc) return { ok: false, error: t('somethingWrong') }
  const { data, error } = await admin.storage.from(DOCUMENTS_BUCKET).createSignedUrl(doc.storage_path as string, 120)
  if (error || !data) return { ok: false, error: t('somethingWrong') }
  return { ok: true, url: data.signedUrl }
}
