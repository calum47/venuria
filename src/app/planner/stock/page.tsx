import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import StockSection, { plannerStockOwner } from './StockSection'
import { getTranslations } from 'next-intl/server'

/**
 * My Stock: team-shared retail inventory (welcome bags, favours, add-ons), separate from the floor-plan catalog.
 * Every team member sees everything; writing is by role (managers/leads everything, members only add orders and record items used).
 * The database enforces it; canManage just hides buttons. Orders is a plain status log (pending/received); order tracking is v2.
 */
export default async function StockPage() {
  const t = await getTranslations('Stock')
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{t('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }

  return (
    <main className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="mx-auto max-w-5xl 3xl:max-w-[88rem] space-y-5">
        <div>
          <h1 className="text-3xl font-semibold text-gray-900">{t('myStock')}</h1>
          <p className="mt-0.5 text-sm text-gray-500">{t('subtitle', { currency: ctx.team.currency })}</p>
        </div>
        <StockSection supabase={supabase} owner={plannerStockOwner(ctx)} />
      </div>
    </main>
  )
}
