import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { needsSeat } from '@/lib/guests'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { daysUntil } from '@/lib/projectDates'
import { formatMoney, paymentStatus, sumAmounts } from '@/lib/payments'
import { areaHint, summariseAreas } from '@/lib/hubAreas'
import { capacityLine } from '@/lib/capacity'
import type { DbProjectRoomSetting } from '@/types/db'
import ViewOnlyBanner from '@/components/ViewOnlyBanner'
import { HubIcon, type HubIconName } from '@/components/brand/HubIcon'
import { HubSection } from './HubParts'
import ProjectLinks from './ProjectLinks'
import type { LinkItem } from '@/lib/projectLinks'
import { getProjectHeader } from '@/lib/projectHeader'

type Params = { projectId: string }

/**
 * Overview: what needs doing and one status line per section. The sidebar does the navigating, so this page
 * only says where things stand. All reads run in one parallel batch; RLS decides what this planner gets.
 */
export default async function ProjectOverviewPage({ params }: { params: Promise<Params> }) {
  const { projectId } = await params
  const th = await getTranslations('Hub')
  const tn = await getTranslations('ProjectNav')
  const ta = await getTranslations('Areas')
  const tcap = await getTranslations('Capacity')
  const locale = (await getLocale()) as Locale
  const supabase = await createClient()
  const [ctx, header] = await Promise.all([getPlannerContext(supabase), getProjectHeader(projectId)])
  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{(await getTranslations('Planner'))('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }
  if (!header) notFound()
  const viewOnly = header.access === 'view'

  const { data: project } = await supabase.from('projects').select('id, event_date, venue_id, budget_total').eq('id', projectId).maybeSingle()
  if (!project) notFound()

  const [
    { data: payments },
    { data: guestRows },
    { data: seatRows },
    { count: blockCount },
    { data: roomRows },
    { data: objectRows },
    { data: settingRows },
    { data: taskRows },
    { count: inspoCount },
    { data: vendorRows },
    { count: threadCount },
    { data: rsvpRow },
    { data: linkRows },
  ] = await Promise.all([
    supabase.from('project_payments').select('due_date, paid_at, amount').eq('project_id', projectId),
    supabase.from('guests').select('id, is_vip, age_group, seat_dismissed_at, rsvp_status, invitation_status').eq('project_id', projectId),
    supabase.from('seat_assignments').select('guest_id, layout_object_id').eq('project_id', projectId),
    supabase.from('timetable_blocks').select('id', { count: 'exact', head: true }).eq('project_id', projectId),
    supabase.from('rooms').select('id, name, type, capacity_seated, capacity_standing').eq('venue_id', project.venue_id).order('name'),
    supabase.from('layout_objects').select('id, room_id, catalog_item_id').eq('project_id', projectId),
    supabase.from('project_room_settings').select('*').eq('project_id', projectId),
    supabase.from('project_tasks').select('status').eq('project_id', projectId),
    supabase.from('inspo_images').select('id', { count: 'exact', head: true }).eq('project_id', projectId),
    supabase.from('project_vendors').select('rental_company_id').eq('project_id', projectId),
    supabase.from('project_vendor_threads').select('id', { count: 'exact', head: true }).eq('project_id', projectId),
    supabase.from('project_rsvp').select('enabled').eq('project_id', projectId).maybeSingle(),
    // RLS returns nothing to view-only planners; the card is hidden for them anyway.
    supabase.from('project_links').select('id, label, url, shared_with_couple, password_cipher').eq('project_id', projectId).order('position').order('created_at'),
  ])
  const links: LinkItem[] = (linkRows ?? []).map((r) => ({ id: r.id, label: r.label, url: r.url, shared: r.shared_with_couple, hasPassword: r.password_cipher !== null }))

  const usedItemIds = [...new Set((objectRows ?? []).map((o) => o.catalog_item_id).filter((x): x is string => !!x))]
  const { data: catRows } = usedItemIds.length
    ? await supabase.from('catalog_items').select('id, category').in('id', usedItemIds)
    : { data: [] as { id: string; category: string }[] }

  // Guests
  const seated = new Set((seatRows ?? []).map((s) => s.guest_id))
  const needSeat = (guestRows ?? []).filter((g) => needsSeat(g, seated.has(g.id) ? 1 : 0)).length
  const invited = (guestRows ?? []).filter((g) => g.invitation_status !== 'rejected')
  const answered = invited.filter((g) => g.rsvp_status !== null).length
  const notDeclined = (guestRows ?? []).filter((g) => g.rsvp_status !== 'declined').length

  // Areas: every room of the venue, with what this project has placed in it.
  const areas = summariseAreas(roomRows ?? [], objectRows ?? [], new Map((catRows ?? []).map((c) => [c.id, c.category])), (seatRows ?? []).map((s) => ({ layout_object_id: s.layout_object_id })))
  const settingByRoom = new Map(((settingRows ?? []) as DbProjectRoomSetting[]).map((s) => [s.room_id, s]))
  const roomById = new Map((roomRows ?? []).map((r) => [r.id, r]))
  const areaRows = areas.map((a) => {
    const room = roomById.get(a.id)
    const setting = settingByRoom.get(a.id)
    const line = room ? capacityLine(room, setting?.mode ?? null, a.chairs, notDeclined, setting?.override_load ?? null, tcap) : null
    return { a, shown: line && line.state !== 'unknown' ? line : null }
  })
  const overCount = areaRows.filter((r) => r.shown?.state === 'over').length
  const furnishedAreas = new Set((objectRows ?? []).map((o) => o.room_id)).size

  // Money
  const all = payments ?? []
  const overdue = all.filter((p) => paymentStatus(p).kind === 'overdue').length
  const unpaid = all.filter((p) => !p.paid_at).length
  const paymentsHint =
    all.length === 0 ? th('noPaymentsAdded') : overdue > 0 ? th('overdueUnpaid', { overdue, unpaid, total: all.length }) : unpaid > 0 ? th('unpaidOf', { unpaid, total: all.length }) : th('allPaid', { total: all.length })
  const committed = sumAmounts(all.map((p) => Number(p.amount)))
  const budgetHint =
    project.budget_total === null || project.budget_total === undefined
      ? th('budgetNotSet')
      : th('budgetCommitted', { committed: formatMoney(committed, ctx.team.currency, locale), total: formatMoney(Number(project.budget_total), ctx.team.currency, locale) })

  const openTasks = (taskRows ?? []).filter((x) => x.status !== 'done').length
  const base = `/planner/projects/${projectId}`
  const attention: { key: string; text: string; href: string; red: boolean }[] = []
  if (!viewOnly && overdue > 0) attention.push({ key: 'pay', text: th('attOverdue', { count: overdue }), href: `${base}/payments`, red: true })
  if (needSeat > 0) attention.push({ key: 'seat', text: th('attNeedSeat', { count: needSeat }), href: `${base}/guests`, red: false })
  if (overCount > 0) attention.push({ key: 'over', text: th('attOverCapacity', { count: overCount }), href: `/editor/${projectId}`, red: false })
  const isToday = project.event_date ? daysUntil(project.event_date) === 0 : false

  const lines: { key: string; icon: HubIconName; title: string; hint: string; href: string; tone?: string; progress?: number }[] = [
    { key: 'plan', icon: 'editor', title: tn('floorPlan'), hint: th('floorPlanHint', { count: furnishedAreas }), href: `/editor/${projectId}` },
    { key: 'furniture', icon: 'summary', title: tn('furniture'), hint: th('furnitureHint'), href: `${base}/furniture` },
    { key: 'guests', icon: 'guests', title: tn('guests'), hint: invited.length === 0 ? th('noGuestsYet') : th('guestsAnswered', { answered, total: invited.length }), href: `${base}/guests`, progress: invited.length ? Math.round((answered / invited.length) * 100) : undefined },
    { key: 'rsvp', icon: 'rsvp', title: tn('rsvpPage'), hint: rsvpRow?.enabled ? th('rsvpOn') : th('rsvpOff'), href: `${base}/rsvp` },
    { key: 'timetable', icon: 'timetable', title: tn('timetable'), hint: !blockCount ? th('timetableEmpty') : th('blocksScheduled', { count: blockCount }), href: `${base}/timetable` },
    ...(!viewOnly
      ? [
          { key: 'vendors', icon: 'vendors' as const, title: tn('vendors'), hint: th('vendorsHint', { vendors: (vendorRows ?? []).length, requests: threadCount ?? 0 }), href: `${base}/vendors` },
          { key: 'money', icon: 'money' as const, title: tn('money'), hint: `${paymentsHint} · ${budgetHint}`, href: `${base}/payments`, tone: overdue > 0 ? 'text-red-600' : undefined },
        ]
      : []),
    { key: 'tasks', icon: 'tasks', title: tn('tasks'), hint: (taskRows ?? []).length === 0 ? th('tasksNone') : th('tasksOpen', { open: openTasks, total: (taskRows ?? []).length }), href: `${base}/tasks` },
    { key: 'inspo', icon: 'inspo', title: tn('inspo'), hint: (inspoCount ?? 0) === 0 ? th('inspoNone') : th('inspoCount', { count: inspoCount ?? 0 }), href: `${base}/inspo` },
  ]

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-5 3xl:max-w-[100rem]">
        {viewOnly && <ViewOnlyBanner />}

        {isToday && (
          <Link href={`${base}/live`} className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800 hover:bg-brand-100">
            <HubIcon name="live" />
            {th('liveToday')}
          </Link>
        )}

        {attention.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
            <span aria-hidden className={`h-2 w-2 rounded-full ${attention.some((x) => x.red) ? 'bg-red-500' : 'bg-amber-500'}`} />
            <span className="mr-1 text-sm font-medium text-gray-900">{th('attentionBar', { count: attention.length })}</span>
            {attention.map((x) => (
              <Link key={x.key} href={x.href} className={`rounded-full px-2.5 py-0.5 text-xs ${x.red ? 'bg-red-50 text-red-700 hover:bg-red-100' : 'bg-amber-50 text-amber-800 hover:bg-amber-100'}`}>{x.text}</Link>
            ))}
          </div>
        )}

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section data-tour="hub">
            <h2 className="mb-2 font-serif text-xl font-semibold text-gray-900">{th('sectionsTitle')}</h2>
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              {lines.map((l) => (
                <li key={l.key}>
                  <Link href={l.href} className="group flex items-center gap-3 px-4 py-3 text-sm hover:bg-gray-50">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600"><HubIcon name={l.icon} className="h-4 w-4" /></span>
                    <span className="w-40 shrink-0 font-medium text-gray-900">{l.title}</span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate ${l.tone ?? 'text-gray-500'}`}>{l.hint}</span>
                      {l.progress !== undefined && (
                        <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-gray-100">
                          <span className="block h-full rounded-full bg-brand-500" style={{ width: `${l.progress}%` }} />
                        </span>
                      )}
                    </span>
                    <span aria-hidden className="text-gray-300 group-hover:text-gray-500">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <div className="overflow-hidden self-start rounded-2xl border border-gray-200 bg-white shadow-sm">
            <HubSection
              dataTour="areas"
              open
              title={th('areasTitle')}
              helper={th('areasHelper')}
              status={areas.length === 0 ? undefined : overCount > 0 ? th('areasOver', { count: areas.length, over: overCount }) : th('areasCount', { count: areas.length })}
              statusClass={overCount > 0 ? 'text-amber-700' : 'text-gray-400'}
            >
              {areas.length === 0 ? (
                <p className="text-sm text-gray-400">{th('noAreas')}</p>
              ) : (
                <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
                  {areaRows.map(({ a, shown }) => {
                    const tone = shown?.state === 'over' ? 'text-red-600' : shown?.state === 'acknowledged' || shown?.state === 'near' ? 'text-amber-700' : 'text-gray-500'
                    return (
                      <li key={a.id}>
                        <Link href={`/editor/${projectId}?room=${a.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-0.5 px-4 py-2.5 text-sm hover:bg-gray-50">
                          <span className="w-40 shrink-0 truncate font-medium text-gray-900">{a.name}</span>
                          <span className="min-w-0 flex-1 basis-40 text-gray-500">{areaHint(a, ta)}</span>
                          {shown && <span className={`text-xs ${tone}`}>{shown.text}</span>}
                          <span aria-hidden className="text-gray-300 group-hover:text-gray-500">›</span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </HubSection>
            {!viewOnly && (
              <HubSection open title={th('linksTitle')} status={links.length ? th('linksCount', { count: links.length }) : undefined}>
                <ProjectLinks projectId={projectId} initial={links} />
              </HubSection>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
