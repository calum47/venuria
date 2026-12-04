'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'

/**
 * Saves the vendor's contact details. Goes through update_my_vendor_profile() (migration 049), which can
 * only touch the caller's own company and only its contact fields. Planners' timetables pick the change up
 * automatically (trigger), so there is nothing else to update here.
 */
export async function saveVendorProfile(formData: FormData) {
  const t = await getTranslations('VendorSettings')
  const supabase = await createClient()
  const str = (k: string) => String(formData.get(k) ?? '')
  let instagrams: { handle: string; main: boolean }[] = []
  try {
    const parsed = JSON.parse(str('instagrams'))
    if (Array.isArray(parsed)) {
      instagrams = parsed
        .map((x) => ({ handle: String(x?.handle ?? '').replace(/^@+/, '').trim(), main: !!x?.main }))
        .filter((x) => x.handle)
    }
  } catch {}
  const { error } = await supabase.rpc('update_my_vendor_profile', {
    p_contact_name: str('contactName'),
    p_phone: str('phone'),
    p_email: str('email'),
    p_instagrams: instagrams,
    p_website: str('website'),
  })
  if (error) return { error: error.code === '42501' ? t('notAVendor') : error.message }
  revalidatePath('/rental/settings')
  return { success: true }
}

/** "Furniture to rent?": the vendor's own answer (set_my_vendor_furniture, migration 099). Adds or hides the Furniture page; nothing is deleted. */
export async function saveVendorFurniture(hasFurniture: boolean) {
  const t = await getTranslations('VendorSettings')
  const supabase = await createClient()
  const { error } = await supabase.rpc('set_my_vendor_furniture', { p_has_furniture: hasFurniture })
  if (error) return { error: error.code === '42501' ? t('notAVendor') : error.message }
  revalidatePath('/rental', 'layout')
  return { success: true }
}
