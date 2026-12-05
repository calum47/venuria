import { createClient } from '@/lib/supabase/server'

type Named = { name: string } | null

/** Everything the admin record pages list: venues, companies and the logins tied to them. Read through admin RLS. */
export async function loadAdminDirectory() {
  const supabase = await createClient()
  const [{ data: venues }, { data: venueManagers }, { data: rentalCompanies }, { data: rentalManagers }, { data: planners }] =
    await Promise.all([
      supabase.from('venues').select('id, name, max_capacity_persons, timezone, created_at').order('created_at', { ascending: false }),
      supabase.from('venue_managers').select('id, name, email, user_id, venue_id, venues(name)').order('created_at', { ascending: false }),
      supabase
        .from('rental_companies')
        .select('id, name, contact_email, created_at, is_vendor, has_vendor_stock, kind')
        .order('created_at', { ascending: false }),
      supabase
        .from('rental_managers')
        .select('id, name, email, user_id, rental_company_id, rental_companies(name)')
        .order('created_at', { ascending: false }),
      supabase.from('planners').select('id, name, email, user_id, planner_code, created_at').order('created_at', { ascending: false }),
    ])
  return {
    venues: venues ?? [],
    venueManagers: (venueManagers ?? []).map((m) => ({ ...m, venueName: (m.venues as unknown as Named)?.name ?? null })),
    rentalCompanies: rentalCompanies ?? [],
    rentalManagers: (rentalManagers ?? []).map((m) => ({ ...m, companyName: (m.rental_companies as unknown as Named)?.name ?? null })),
    planners: planners ?? [],
  }
}
