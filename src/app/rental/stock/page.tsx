import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getVendorContext } from '@/lib/supabase/vendorContext'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import VendorShell from '@/components/vendor/VendorShell'
import VendorGuide from '@/components/vendor/VendorGuide'
import StockSection, { plannerStockOwner } from '@/app/planner/stock/StockSection'

/**
 * The vendor's Stock: products with prices, reservations by date and what is free when. A login that is also a
 * planner works on its team's Team stock (one shared stock); a vendor-only login on its own (migration 099).
 */
export default async function VendorStockPage() {
  const t = await getTranslations('Rental')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const ctx = await getVendorContext(supabase)
  if (!user || !ctx) redirect('/rental')
  const planner = ctx.isPlanner ? await getPlannerContext(supabase) : null
  const owner = planner ? plannerStockOwner(planner) : ctx.stockTeamId ? { teamId: ctx.stockTeamId, currency: ctx.currency, canManage: true } : null

  return (
    <VendorShell ctx={ctx}>
      <main className="px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-5 3xl:max-w-[88rem]">
          <VendorGuide supabase={supabase} user={user} ctx={ctx} />
          <div>
            <h1 className="font-serif text-3xl font-semibold text-gray-900">{t('stockTitle')}</h1>
            {planner && <p className="mt-0.5 text-sm text-gray-500">{t('sharedWithTeam', { team: planner.team.name })}</p>}
          </div>
          {owner ? <StockSection supabase={supabase} owner={owner} /> : <p className="text-sm text-gray-500">{t('stockNotReady')}</p>}
        </div>
      </main>
    </VendorShell>
  )
}
