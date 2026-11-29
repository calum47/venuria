import type { VendorContext } from '@/lib/supabase/vendorContext'
import { createClient } from '@/lib/supabase/server'
import VendorNav from './VendorNav'

/** Header for the vendor's project pages (/rental/projects/…): works for pure vendor logins, which have no planner nav. */
export default async function VendorShell({ ctx, children }: { ctx: VendorContext; children: React.ReactNode }) {
  const supabase = await createClient()
  const { count: pendingCount } = await supabase
    .from('project_item_sources').select('project_id', { count: 'exact', head: true })
    .eq('rental_company_id', ctx.companyId).eq('status', 'pending')
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <VendorNav companyName={ctx.companyName} isPlanner={ctx.isPlanner} hasVendorStock={ctx.hasVendorStock} pendingCount={pendingCount ?? 0} />
      <div className="flex-1">{children}</div>
    </div>
  )
}
