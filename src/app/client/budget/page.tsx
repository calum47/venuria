import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { formatMoney } from '@/lib/payments'
import { NOT_LISTED, NO_CATEGORY, UNSORTED_COLOUR, budgetFigures, byCategory, slices } from '@/lib/budget'
import { requireCouple, loadCoupleProject } from '../data'
import PageHeader from '../PageHeader'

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
    admin.from('team_categories').select('id, name, sort_order').eq('team_id', project.teamId),
  ])
  const payments = ((paysRes.data ?? []) as { amount: number; paid_at: string | null; vendor_id: string | null }[]).map((p) => ({ ...p, amount: Number(p.amount) }))
  const figures = budgetFigures(project.budgetTotal, payments)
  const rows = byCategory(payments, (vendorsRes.data ?? []) as { id: string; category_id: string | null }[])
  const cats = (catsRes.data ?? []) as { id: string; name: string; sort_order: number }[]
  const catName = new Map(cats.map((c) => [c.id, c.name]))
  // Same colours as the planner's budget donut: a colour follows its category.
  const colourOf = new Map<string, string>()
  for (const sl of slices(rows, cats)) for (const id of sl.categoryIds) colourOf.set(id, sl.colour)
  // Planned = not yet paid, so the bar is paid + planned against the total (or against both, if they go past it).
  const scale = Math.max(project.budgetTotal ?? 0, figures.paid + figures.planned, 1)
  const w = (n: number) => `${Math.max(0, Math.min(100, (n / scale) * 100))}%`
  const maxRow = Math.max(1, ...rows.map((r) => r.amount))
  const money = (n: number) => formatMoney(n, project.currency, locale)
  const name = (id: string) => (id === NO_CATEGORY || id === NOT_LISTED ? tb('noCategory') : catName.get(id) ?? tb('noCategory'))

  return (
    <div className="space-y-5">
      <PageHeader title={t('budgetTitle')} />
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <p className="text-xs uppercase tracking-[0.2em] text-gray-500">{tb('totalBudget')}</p>
        <p className="mt-1 font-serif font-semibold text-5xl tabular-nums lining-nums text-gray-900">{project.budgetTotal === null ? '—' : money(project.budgetTotal)}</p>
        <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-gray-100" aria-hidden>
          <span className="h-full bg-brand-600" style={{ width: w(figures.paid) }} />
          <span className="h-full bg-brand-300" style={{ width: w(figures.planned) }} />
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3">
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-gray-500"><span className="h-2 w-2 rounded-full bg-brand-600" />{tb('paid')}</dt>
            <dd className="mt-0.5 text-lg font-medium tabular-nums text-gray-900">{money(figures.paid)}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-gray-500"><span className="h-2 w-2 rounded-full bg-brand-300" />{tb('planned')}</dt>
            <dd className="mt-0.5 text-lg font-medium tabular-nums text-gray-900">{money(figures.planned)}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-gray-500"><span className="h-2 w-2 rounded-full bg-gray-200" />{tb('remaining')}</dt>
            <dd className="mt-0.5 text-lg font-medium tabular-nums text-gray-900">{figures.remaining === null ? '—' : money(figures.remaining)}</dd>
          </div>
        </dl>
      </section>
      {rows.length > 0 && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-2xl text-gray-900">{tb('byCategory')}</h2>
          <ul className="space-y-4">
            {rows.map((r) => {
              const colour = colourOf.get(r.id) ?? UNSORTED_COLOUR
              return (
                <li key={r.id}>
                  <div className="flex flex-wrap items-baseline gap-x-3 text-sm">
                    <span className="flex min-w-0 flex-1 items-center gap-2 text-gray-900">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colour }} />
                      {name(r.id)}
                    </span>
                    <span className="font-medium tabular-nums text-gray-900">{money(r.amount)}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100" aria-hidden>
                      <div className="flex h-full" style={{ width: `${(r.amount / maxRow) * 100}%` }}>
                        <span className="h-full" style={{ width: r.amount > 0 ? `${(r.paid / r.amount) * 100}%` : 0, background: colour }} />
                        <span className="h-full flex-1" style={{ background: `${colour}55` }} />
                      </div>
                    </div>
                    <span className="w-28 text-right text-xs tabular-nums text-gray-500">{tb('paid')}: {money(r.paid)}</span>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </div>
  )
}
