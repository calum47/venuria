import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { loadOverview } from '@/lib/plannerOverview'
import PaymentsOverview from '../PaymentsOverview'

/** Every payment across the projects the planner can edit: the calendar and list that used to sit at the bottom of Home. */
export default async function PlannerPaymentsPage() {
  const tx = await getTranslations('Planner')
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) return <main className="p-8"><p className="text-sm text-red-600">{tx('noPlannerAccountLinkedTo')}</p></main>
  const o = await loadOverview(supabase, ctx, undefined, tx)

  return (
    <main className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="mx-auto max-w-6xl space-y-4 3xl:max-w-[100rem]">
        <div>
          <Link href="/planner" className="text-xs text-gray-500 hover:text-gray-800">← {tx('backHome')}</Link>
          <h1 className="font-serif text-3xl font-semibold text-gray-900">{tx('allPaymentsTitle')}</h1>
        </div>
        <PaymentsOverview payments={o.payments} currency={ctx.team.currency} />
      </div>
    </main>
  )
}
