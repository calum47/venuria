import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * The signed-in user as a vendor: the company they manage and its switches. Null if none or the Vendor tag is off.
 *   kind            'rental' = rental company (Furniture is its main page); 'vendor' = vendor (Stock is its main page).
 *   hasVendorStock  "Furniture to rent?": adds the Furniture page (catalogue counts synced with the editor).
 *   stockTeamId     whose Stock the vendor uses: its planner team when the login is also a planner, else its own (099).
 *   isPlanner       the same login is also a planner.
 */
export type VendorContext = {
  userId: string
  companyId: string
  companyName: string
  kind: 'rental' | 'vendor'
  hasVendorStock: boolean
  stockTeamId: string | null
  currency: string
  isPlanner: boolean
}

type CompanyRow = {
  name: string
  is_vendor: boolean
  has_vendor_stock: boolean
  kind: 'rental' | 'vendor' | null
  team_id: string | null
  teams: { currency: string } | null
}

export async function getVendorContext(supabase: SupabaseClient): Promise<VendorContext | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const [{ data: rm }, { data: planner }] = await Promise.all([
    supabase
      .from('rental_managers')
      .select('rental_company_id, rental_companies(name, is_vendor, has_vendor_stock, kind, team_id, teams(currency))')
      .eq('user_id', user.id)
      .maybeSingle(),
    supabase.from('planners').select('id').eq('user_id', user.id).maybeSingle(),
  ])
  const co = rm as { rental_company_id: string; rental_companies: CompanyRow | null } | null
  if (!co?.rental_companies || co.rental_companies.is_vendor === false) return null
  return {
    userId: user.id,
    companyId: co.rental_company_id,
    companyName: co.rental_companies.name,
    kind: co.rental_companies.kind === 'rental' ? 'rental' : 'vendor',
    hasVendorStock: co.rental_companies.has_vendor_stock !== false,
    stockTeamId: co.rental_companies.team_id ?? null,
    currency: co.rental_companies.teams?.currency ?? 'EUR',
    isPlanner: !!planner,
  }
}

/** Where the vendor side opens: a rental company with furniture on Furniture, everyone else on Stock. */
export function vendorHome(ctx: Pick<VendorContext, 'kind' | 'hasVendorStock'>): string {
  return ctx.kind === 'rental' && ctx.hasVendorStock ? '/rental/furniture' : '/rental/stock'
}
