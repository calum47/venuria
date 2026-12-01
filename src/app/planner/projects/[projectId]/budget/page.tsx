import { projectTitle } from '@/lib/projectTitle'
import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { notFound, redirect } from 'next/navigation'
import { getProjectAccess } from '@/lib/projectAccess'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { formatDate } from '@/lib/projectDates'
import type { DbTeamCategory, DbTeamVendor } from '@/types/db'
import BudgetApp, { type BudgetPaymentRow } from './BudgetApp'

type Params = { projectId: string }

/**
 * Budget: the planner's total for the couple, and Paid / Planned / Remaining worked out from the
 * project's payments (plain sums, recalculated every time the page opens), split by vendor category.
 * Same access as Payments & documents: people who can edit the project.
 */
export default async function BudgetPage({ params }: { params: Promise<Params> }) {
  const { projectId } = await params
  const supabase = await createClient()
  const t = await getTranslations('Budget')
  const locale = (await getLocale()) as Locale
  const ctx = await getPlannerContext(supabase)
  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{(await getTranslations('Planner'))('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }
  if ((await getProjectAccess(supabase, projectId)) !== 'edit') redirect(`/planner/projects/${projectId}`)

  const { data: project } = await supabase
    .from('projects')
    .select('id, event_date, couple_names, budget_total, venues(name)')
    .eq('id', projectId)
    .maybeSingle()
  if (!project) notFound()

  const [{ data: payments, error: pErr }, { data: vendors, error: vErr }, { data: categories, error: cErr }] = await Promise.all([
    supabase.from('project_payments').select('id, amount, paid_at, vendor_id, vendor_name').eq('project_id', projectId),
    supabase.from('team_vendors').select('*').eq('team_id', ctx.team.id).order('name'),
    supabase.from('team_categories').select('*').eq('team_id', ctx.team.id).order('sort_order').order('name'),
  ])
  const loadError = pErr ?? vErr ?? cErr

  const venueName = (project.venues as unknown as { name: string } | null)?.name ?? (await getTranslations('Common'))('unknownVenue')
  const title = projectTitle(project.couple_names, venueName)

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="max-w-5xl 3xl:max-w-[88rem] mx-auto space-y-5">
        <div>
          <Link href={`/planner/projects/${projectId}`} className="text-sm text-gray-500 hover:text-gray-900">← {title}</Link>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight text-gray-900">{t('pageTitle')}</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {venueName}
            {project.event_date ? ` · ${formatDate(project.event_date, locale)}` : ''} · {ctx.team.currency}
          </p>
        </div>

        {loadError && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{t('loadError', { message: loadError.message })}</p>
        )}

        <BudgetApp
          projectId={projectId}
          teamId={ctx.team.id}
          currency={ctx.team.currency}
          initialTotal={project.budget_total === null || project.budget_total === undefined ? null : Number(project.budget_total)}
          payments={((payments ?? []) as BudgetPaymentRow[]).map((p) => ({ ...p, amount: Number(p.amount) }))}
          initialVendors={(vendors ?? []) as DbTeamVendor[]}
          initialCategories={(categories ?? []) as DbTeamCategory[]}
        />
      </div>
    </main>
  )
}
