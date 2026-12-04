import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { attentionText, buildAttention, loadOverview } from '@/lib/plannerOverview'
import { formatMoney } from '@/lib/payments'
import NeedsAttention from '../NeedsAttention'

/** The whole "Needs attention" list (Home shows the first five). */
export default async function PlannerAttentionPage() {
  const tx = await getTranslations('Planner')
  const to = await getTranslations('Overview')
  const tt = await getTranslations('Tasks')
  const locale = (await getLocale()) as Locale
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) return <main className="p-8"><p className="text-sm text-red-600">{tx('noPlannerAccountLinkedTo')}</p></main>
  const o = await loadOverview(supabase, ctx, undefined, tx)
  const items = buildAttention(o, null, attentionText(to), (n) => formatMoney(n, ctx.team.currency, locale), Infinity)

  return (
    <main className="px-4 py-6 sm:px-8 lg:py-8">
      <div className="mx-auto max-w-3xl space-y-4">
        <Link href="/planner" className="text-xs text-gray-500 hover:text-gray-800">← {tx('backHome')}</Link>
        <NeedsAttention
          title={to('attentionTitle')}
          items={items}
          empty={to('attentionEmpty')}
          footer={o.notices.length > 0 ? { href: '/planner/tasks', label: tt('openMyTasks') } : undefined}
        />
      </div>
    </main>
  )
}
