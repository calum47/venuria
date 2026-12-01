import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { formatMoney } from '@/lib/payments'
import { NOT_LISTED, NO_CATEGORY, budgetFigures, byCategory } from '@/lib/budget'
import { requireCouple, loadCoupleProject } from '../data'

/** The budget, read-only, with the true totals of all the project's payments (decided 1 Dec 2026, option B). */
export default async function CoupleBudgetPage() {
  const { ctx, admin } = await requireCouple()
  const t = await getTranslations('CoupleArea')
  const tb = await getTranslations('Budget')
  const locale = (await getLocale()) as Locale
  const project = await loadCoupleProject(admin, ctx.projectId)
  if (!project) return <p className="text-sm text-gray-500">{t('noProject')}</p>
  const [paysRes, vendorsRes, catsRes] = await Promise.all([
    admin.from('project_payments').select('amount, paid_at, vendor_id').eq('project_id', ctx.projectId),
    admin.from('team_vendors').select('id, category_id').eq('team_id', project.teamId),
    admin.from('team_categories').select('id, name').eq('team_id', project.teamId),
  ])
  const payments = ((paysRes.data ?? []) as { amount: number; paid_at: string | null; vendor_id: string | null }[]).map((p) => ({ ...p, amount: Number(p.amount) }))
  const figures = budgetFigures(project.budgetTotal, payments)
  const rows = byCategory(payments, (vendorsRes.data ?? []) as { id: string; category_id: string | null }[])
  const catName = new Map(((catsRes.data ?? []) as { id: string; name: string }[]).map((c) => [c.id, c.name]))
  const money = (n: number) => formatMoney(n, project.currency, locale)
  const name = (id: string) => (id === NO_CATEGORY || id === NOT_LISTED ? tb('noCategory') : catName.get(id) ?? tb('noCategory'))

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-semibold text-gray-900">{t('budgetTitle')}</h1>
      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-gray-500">{tb('totalBudget')}</p>
          <p className="mt-1 font-serif text-5xl tabular-nums text-gray-900">{project.budgetTotal === null ? '—' : money(project.budgetTotal)}</p>
        </div>
        <dl className="grid grid-cols-3 gap-3">
          <div><dt className="text-[11px] uppercase tracking-wide text-gray-500">{tb('paid')}</dt><dd className="text-lg font-medium tabular-nums text-gray-900">{money(figures.paid)}</dd></div>
          <div><dt className="text-[11px] uppercase tracking-wide text-gray-500">{tb('planned')}</dt><dd className="text-lg font-medium tabular-nums text-gray-900">{money(figures.planned)}</dd></div>
          <div><dt className="text-[11px] uppercase tracking-wide text-gray-500">{tb('remaining')}</dt><dd className="text-lg font-medium tabular-nums text-gray-900">{figures.remaining === null ? '—' : money(figures.remaining)}</dd></div>
        </dl>
      </section>
      {rows.length > 0 && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <h2 className="mb-3 text-lg font-medium text-gray-900">{tb('byCategory')}</h2>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-gray-100">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-1.5 text-gray-900">{name(r.id)}</td>
                  <td className="py-1.5 text-right tabular-nums text-gray-900">{money(r.amount)}</td>
                  <td className="py-1.5 text-right tabular-nums text-gray-500">{tb('paid')}: {money(r.paid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
