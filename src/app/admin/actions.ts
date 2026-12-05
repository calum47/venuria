'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'

/** Plain insert, protected by the admin_manage_venues RLS policy, so the normal session client is used. */
export async function createVenue(formData: FormData) {
  const t = await getTranslations('Errors')
  const supabase = await createClient()

  const name = formData.get('name') as string
  const maxCapacityRaw = formData.get('maxCapacityPersons') as string
  const timezone = (formData.get('timezone') as string | null) || 'Europe/Madrid'

  if (!name) {
    return { error: t('venueNameIsRequired') }
  }

  const { error } = await supabase.from('venues').insert({
    name,
    max_capacity_persons: maxCapacityRaw ? Number(maxCapacityRaw) : null,
    timezone,
  })

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/admin', 'layout')
  return { success: true }
}

/** Same as createVenue, with admin_manage_rental_companies. */
export async function createRentalCompany(formData: FormData) {
  const t = await getTranslations('Errors')
  const supabase = await createClient()

  const name = formData.get('name') as string
  const contactEmail = formData.get('contactEmail') as string
  const kind = formData.get('kind') === 'rental' ? 'rental' : 'vendor'
  const hasFurniture = formData.get('hasFurniture') === 'yes'

  if (!name) {
    return { error: t('rentalCompanyNameIsRequired') }
  }

  // A stock team of its own is created by the database (migration 099).
  const { error } = await supabase.from('rental_companies').insert({
    name,
    contact_email: contactEmail || null,
    kind,
    has_vendor_stock: hasFurniture,
  })

  if (error) {
    return { error: error.message }
  }

  revalidatePath('/admin', 'layout')
  return { success: true }
}

/** Gives an existing planner a vendor company on the same login. Admin only (RLS). */
export async function addVendorRole(formData: FormData) {
  const t = await getTranslations('Errors')
  const supabase = await createClient()

  const plannerId = formData.get('plannerId') as string
  const companyName = ((formData.get('companyName') as string) ?? '').trim()
  if (!plannerId) return { error: t('chooseThePlanner') }
  if (!companyName) return { error: t('vendorCompanyNameIsRequired') }

  const { data: planner } = await supabase.from('planners').select('id, user_id, name, email, team_id').eq('id', plannerId).maybeSingle()
  if (!planner) return { error: t('thatPlannerWasNotFound') }

  const { data: existing } = await supabase.from('rental_managers').select('id').eq('user_id', planner.user_id).maybeSingle()
  if (existing) return { error: t('nameIsAlreadyLinkedTo', { name: planner.name }) }

  const { data: company, error: cErr } = await supabase
    .from('rental_companies')
    // One shared stock for a login that is both: the company uses the planner's team stock (migration 099).
    .insert({ name: companyName, contact_email: planner.email || null, team_id: planner.team_id })
    .select('id')
    .single()
  if (cErr || !company) return { error: cErr?.message ?? t('couldNotCreateTheCompany') }

  const { error: mErr } = await supabase
    .from('rental_managers')
    .insert({ rental_company_id: company.id, user_id: planner.user_id, name: planner.name, email: planner.email })
  if (mErr) {
    // Don't leave a company nobody manages behind.
    await supabase.from('rental_companies').delete().eq('id', company.id)
    return { error: mErr.message }
  }

  revalidatePath('/admin', 'layout')
  return { success: true }
}

/** Admin switches for a vendor: type, the "Vendor" tag and Furniture to rent. Hide-only, nothing is deleted. A non-admin's update changes no rows, which we report. */
export async function setVendorAccess(companyId: string, isVendor: boolean, hasVendorStock: boolean, kind: 'rental' | 'vendor') {
  const t = await getTranslations('Errors')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('rental_companies')
    .update({ is_vendor: isVendor, has_vendor_stock: hasVendorStock, kind: kind === 'rental' ? 'rental' : 'vendor' })
    .eq('id', companyId)
    .select('id')
  if (error) return { error: error.message }
  if (!data || data.length === 0) return { error: t('vendorAccessNotSaved') }
  revalidatePath('/admin', 'layout')
  revalidatePath('/rental')
  revalidatePath('/planner')
  return { success: true }
}

/** Gives an existing vendor login a planner role: a team of one with the vendor as manager. Admin only (RLS). */
export async function addPlannerRole(formData: FormData) {
  const t = await getTranslations('Errors')
  const supabase = await createClient()

  const managerId = formData.get('rentalManagerId') as string
  if (!managerId) return { error: t('chooseTheVendorLogin') }

  const { data: manager } = await supabase
    .from('rental_managers')
    .select('id, user_id, name, email, rental_companies(team_id)')
    .eq('id', managerId)
    .maybeSingle()
  if (!manager) return { error: t('thatVendorLoginWasNotFound') }

  const { data: existing } = await supabase.from('planners').select('id').eq('user_id', manager.user_id).maybeSingle()
  if (existing) return { error: t('nameIsAlreadyAPlanner', { name: manager.name }) }

  // The vendor's own stock team (migration 099) becomes its planner team, so its Stock carries over as Team stock.
  // It only qualifies while no planner is in it yet.
  const stockTeamId = (manager.rental_companies as unknown as { team_id: string | null } | null)?.team_id ?? null
  let reusedTeam = false
  if (stockTeamId) {
    const { count } = await supabase.from('planners').select('id', { count: 'exact', head: true }).eq('team_id', stockTeamId)
    reusedTeam = (count ?? 0) === 0
  }
  let team: { id: string } | null = reusedTeam ? { id: stockTeamId as string } : null
  if (reusedTeam) {
    await supabase.from('teams').update({ name: t('nameSTeam', { name: String(manager.name).trim() }) }).eq('id', stockTeamId as string)
  } else {
    const { data: created, error: teamError } = await supabase
      .from('teams')
      .insert({ name: t('nameSTeam', { name: String(manager.name).trim() }) })
      .select('id')
      .single()
    if (teamError || !created) return { error: teamError?.message ?? t('failedToCreateTheTeam') }
    team = created
  }
  if (!team) return { error: t('failedToCreateTheTeam') }

  const { error: pErr } = await supabase.from('planners').insert({
    user_id: manager.user_id,
    name: manager.name,
    email: manager.email,
    planner_code: Math.random().toString(36).slice(2, 8).toUpperCase(),
    team_id: team.id,
    role: 'manager',
  })
  if (pErr) {
    if (!reusedTeam) await supabase.from('teams').delete().eq('id', team.id)
    return { error: pErr.message }
  }

  revalidatePath('/admin', 'layout')
  revalidatePath('/planner')
  revalidatePath('/rental')
  return { success: true }
}

/** The venue's time zone (migration 071). A trigger refuses names the database does not know. Admin RLS applies. */
export async function updateVenueTimezone(venueId: string, timezone: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { error } = await supabase.from('venues').update({ timezone }).eq('id', venueId)
  if (error) return { error: error.message }
  revalidatePath('/admin', 'layout')
  return {}
}
