'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'

/** The vendor answers a planner's request: accept all (qty = requested), accept part, or decline (0). */
export async function respondToRequest(projectId: string, catalogItemId: string, accepted: number) {
  const t = await getTranslations('Errors')
  const supabase = await createClient()
  const qty = Math.max(0, Math.floor(Number.isFinite(accepted) ? accepted : 0))
  const { error } = await supabase.rpc('respond_to_item_request', { p_project: projectId, p_item: catalogItemId, p_accepted: qty })
  if (error) return { error: error.code === '22023' ? t('requestAcceptedTooMany') : error.code === '42501' ? t('requestNotFound') : error.message }
  revalidatePath('/rental/requests')
  revalidatePath(`/rental/projects/${projectId}/materials`)
  revalidatePath(`/planner/projects/${projectId}/furniture`)
  return { success: true }
}

/** When the requested furniture leaves and comes back (delivery and pickup). Both empty = the event date again. */
export async function setRequestDates(projectId: string, catalogItemId: string, outDate: string | null, backDate: string | null) {
  const t = await getTranslations('Errors')
  const supabase = await createClient()
  const iso = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null)
  const { error } = await supabase.rpc('set_item_request_dates', { p_project: projectId, p_item: catalogItemId, p_out: iso(outDate), p_back: iso(backDate) })
  if (error) return { error: error.code === '42501' ? t('requestNotFound') : error.message }
  revalidatePath('/rental/requests')
  revalidatePath(`/planner/projects/${projectId}/furniture`)
  return { success: true }
}
