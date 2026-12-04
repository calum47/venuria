import type { SupabaseClient } from '@supabase/supabase-js'
import type { User } from '@supabase/supabase-js'
import GettingStarted from '@/components/onboarding/GettingStarted'
import { vendorGuide } from '@/lib/gettingStartedServer'
import { roleState } from '@/lib/gettingStarted'
import type { VendorContext } from '@/lib/supabase/vendorContext'

/** The vendor's Getting started guide, on whichever page the vendor side opens with (Stock or Furniture). */
export default async function VendorGuide({ supabase, user, ctx }: { supabase: SupabaseClient; user: User; ctx: VendorContext }) {
  const guide = roleState(user.user_metadata, 'vendor')
  if (guide.hidden) return null
  const steps = await vendorGuide(supabase, ctx.companyId, ctx.hasVendorStock, ctx.stockTeamId, guide)
  if (steps.length === 0) return null
  return <GettingStarted role="vendor" steps={steps} initial={guide} />
}
