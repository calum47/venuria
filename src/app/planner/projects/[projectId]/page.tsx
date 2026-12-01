import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import type { Locale } from '@/i18n/config'
import { needsSeat } from '@/lib/guests'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import { countdownLabel, formatDate } from '@/lib/projectDates'
import { projectTitle } from '@/lib/projectTitle'
import ProjectNameEditor from './ProjectNameEditor'
import DeleteProjectSection from './DeleteProjectSection'
import { formatMoney, paymentStatus, sumAmounts } from '@/lib/payments'
import { areaHint, summariseAreas } from '@/lib/hubAreas'
import { capacityLine } from '@/lib/capacity'
import type { DbProjectRoomSetting } from '@/types/db'
import ProjectOrders from './ProjectOrders'
import CoupleAccessCard from './CoupleAccessCard'
import ProjectVendors, { type VendorThread } from './ProjectVendors'
import { getProjectAccess } from '@/lib/projectAccess'
import ViewOnlyBanner from '@/components/ViewOnlyBanner'
import { HubTile } from '@/components/brand/HubCard'
import type { DbStockOrder } from '@/types/db'

type Params = { projectId: string }

/**
 * The project's landing page: only a navigation layer, each card links to a screen that owns its own data (a new section is one more card).
 * Access is whatever RLS lets this planner read; a project they can't see looks the same as one that doesn't exist.
 */
export default async function ProjectHubPage({ params }: { params: Promise<Params> }) {
  const { projectId } = await params
  const th = await getTranslations('Hub')
  const ta = await getTranslations('Areas')
  const tcap = await getTranslations('Capacity')
  const tdates = await getTranslations('Dates')
  const tc = await getTranslations('Common')
  const locale = (await getLocale()) as Locale
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) {
    return (
      <main className="p-8">
        <p className="text-sm text-red-600">{(await getTranslations('Planner'))('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }

  const { data: project } = await supabase
    .from('projects')
    .select('id, status, event_date, venue_id, planner_id, couple_names, budget_total, venues(name)')
    .eq('id', projectId)
    .maybeSingle()
  if (!project) notFound()
  // Vendors (rental companies with the Vendor tag) that can be added to this project, and who already is.
  const [{ data: vendorOptions }, { data: vendorRows }, { data: vendorThreadRows }] = await Promise.all([
    supabase.from('rental_companies').select('id, name').eq('is_vendor', true).order('name'),
    supabase.from('project_vendors').select('rental_company_id').eq('project_id', projectId),
    supabase.from('project_vendor_threads').select('id, rental_company_id, title, quantity').eq('project_id', projectId).order('created_at'),
  ])
  // 'view' = a Member looking at a Public project they are not assigned to (migration 038).
  const viewOnly = (await getProjectAccess(supabase, projectId)) === 'view'

  const { data: payments } = await supabase
    .from('project_payments')
    .select('due_date, paid_at, amount')
    .eq('project_id', projectId)

  const { data: guestRows } = await supabase
    .from('guests')
    .select('id, is_vip, age_group, seat_dismissed_at, rsvp_status')
    .eq('project_id', projectId)
  const { data: seatRows } = await supabase
    .from('seat_assignments')
    .select('guest_id')
    .eq('project_id', projectId)
  const seated = new Set((seatRows ?? []).map((s) => s.guest_id))
  const needSeat = (guestRows ?? []).filter((g) => needsSeat(g, seated.has(g.id) ? 1 : 0)).length
  const declined = (guestRows ?? []).filter((g) => g.rsvp_status === 'declined').length
  const guestCount = (guestRows?.length ?? 0) - declined
  const vipCount = (guestRows ?? []).filter((g) => g.is_vip).length
  const guestsHint =
    (guestRows?.length ?? 0) === 0
      ? th('noGuestsYet')
      : `${th('guestsSummary', { count: guestCount })}${vipCount > 0 ? th('vipPart', { count: vipCount }) : ''}${declined > 0 ? th('declinedPart', { count: declined }) : ''}${needSeat > 0 ? th('needSeatPart', { count: needSeat }) : ''}`

  const { count: blockCount } = await supabase
    .from('timetable_blocks')
    .select('id', { count: 'exact', head: true })
    .eq('project_id', projectId)
  const timetableHint =
    !blockCount ? th('timetableEmpty') : th('blocksScheduled', { count: blockCount })

  // Areas: every room of the venue, with what this project has placed in it.
  const [{ data: roomRows }, { data: objectRows }, { data: assignRows }, { data: orderRows }, { data: itemRows }, { data: settingRows }, { count: guestTotal }] = await Promise.all([
    supabase.from('rooms').select('id, name, type, capacity_seated, capacity_standing').eq('venue_id', project.venue_id).order('name'),
    supabase.from('layout_objects').select('id, room_id, catalog_item_id').eq('project_id', projectId),
    supabase.from('seat_assignments').select('layout_object_id').eq('project_id', projectId),
    supabase.from('stock_orders').select('*').eq('project_id', projectId).order('ordered_at', { ascending: false }).limit(200),
    supabase.rpc('stock_items_for_me').select('id, name').order('name'),
    supabase.from('project_room_settings').select('*').eq('project_id', projectId),
    supabase.from('guests').select('id', { count: 'exact', head: true }).eq('project_id', projectId).or('rsvp_status.is.null,rsvp_status.neq.declined'),
  ])
  const settingByRoom = new Map(((settingRows ?? []) as DbProjectRoomSetting[]).map((s) => [s.room_id, s]))
  const roomById = new Map((roomRows ?? []).map((r) => [r.id, r]))
  const usedItemIds = [...new Set((objectRows ?? []).map((o) => o.catalog_item_id).filter((x): x is string => !!x))]
  const { data: catRows } = usedItemIds.length
    ? await supabase.from('catalog_items').select('id, category').in('id', usedItemIds)
    : { data: [] as { id: string; category: string }[] }
  const areas = summariseAreas(
    roomRows ?? [],
    objectRows ?? [],
    new Map((catRows ?? []).map((c) => [c.id, c.category])),
    assignRows ?? [],
  )

  const venueName = (project.venues as unknown as { name: string } | null)?.name ?? tc('unknownVenue')
  const all = payments ?? []
  const overdue = all.filter((p) => paymentStatus(p).kind === 'overdue').length
  const unpaid = all.filter((p) => !p.paid_at).length
  const paymentsHint =
    all.length === 0
      ? th('noPaymentsAdded')
      : overdue > 0
        ? th('overdueUnpaid', { overdue, unpaid, total: all.length })
        : unpaid > 0
          ? th('unpaidOf', { unpaid, total: all.length })
          : th('allPaid', { total: all.length })

  const { data: taskRows } = await supabase.from('project_tasks').select('status').eq('project_id', projectId)
  const openTasks = (taskRows ?? []).filter((x) => x.status !== 'done').length
  const tasksHint = (taskRows ?? []).length === 0 ? th('tasksNone') : th('tasksOpen', { open: openTasks, total: (taskRows ?? []).length })

  const { data: coupleRow } = viewOnly
    ? { data: null }
    : await supabase.from('couple_accounts').select('username, password_set_at, invite_expires_at').eq('project_id', projectId).maybeSingle()
  // A suggestion for the couple's username: their names without spaces + the wedding date (ddmmyy).
  const usernameSuggestion = `${(project.couple_names ?? '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '')}${project.event_date ? project.event_date.slice(8, 10) + project.event_date.slice(5, 7) + project.event_date.slice(2, 4) : ''}`.slice(0, 40)

  const committed = sumAmounts(all.map((p) => Number(p.amount)))
  const budgetHint =
    project.budget_total === null || project.budget_total === undefined
      ? th('budgetNotSet')
      : th('budgetCommitted', { committed: formatMoney(committed, ctx.team.currency, locale), total: formatMoney(Number(project.budget_total), ctx.team.currency, locale) })

  return (
    <main className="px-4 sm:px-6 py-10">
      <div className="max-w-5xl 3xl:max-w-[88rem] mx-auto space-y-7">
        <div>
          <Link href="/planner" className="text-sm text-gray-500 hover:text-gray-900">{th('backToProjects')}</Link>
          <h1 className="mt-3 text-4xl font-semibold text-gray-900">{projectTitle(project.couple_names, venueName)}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="text-sm text-gray-500">
              {project.couple_names?.trim() ? `${venueName} · ` : ''}{project.event_date ? `${formatDate(project.event_date, locale)} · ${countdownLabel(project.event_date, tdates)}` : th('noEventDate')}
              {project.status ? ` · ${(await getTranslations('Planner'))(`statuses.${project.status as 'in_progress'}`)}` : ''}
            </p>
            {!viewOnly && <ProjectNameEditor projectId={projectId} coupleNames={project.couple_names} />}
          </div>
        </div>

        {viewOnly && <ViewOnlyBanner />}

        <div data-tour="hub" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <HubTile href={`/editor/${projectId}`} icon="editor" title={th('projectEditor')} hint={th('projectEditorHint')} />
          <HubTile href={`/editor/${projectId}/summary`} icon="summary" title={th('layoutSummary')} hint={th('layoutSummaryHint')} />
          {!viewOnly && <HubTile href={`/planner/projects/${projectId}/payments`} icon="payments" title={th('paymentsDocs')} hint={paymentsHint} hintClass={overdue > 0 ? 'text-red-600' : 'text-gray-500'} />}
          <HubTile href={`/planner/projects/${projectId}/tasks`} icon="tasks" title={th('tasks')} hint={tasksHint} />
          {!viewOnly && <HubTile href={`/planner/projects/${projectId}/budget`} icon="budget" title={th('budget')} hint={budgetHint} />}
          <HubTile href={`/planner/projects/${projectId}/timetable`} icon="timetable" title={th('timetable')} hint={timetableHint} />
          <HubTile href={`/planner/projects/${projectId}/rundown`} icon="rundown" title={th('rundown')} hint={th('rundownHint')} />
          <HubTile href={`/planner/projects/${projectId}/guests`} icon="guests" title={th('guestDetails')} hint={guestsHint} hintClass={needSeat > 0 ? 'text-amber-700' : 'text-gray-500'} />
          <HubTile href={`/planner/projects/${projectId}/live`} icon="live" title={th('liveDay')} hint={th('liveDayHint')} />
        </div>

        <section data-tour="areas" className="space-y-2" aria-labelledby="areas-h">
          <h2 id="areas-h" className="text-lg font-medium text-gray-900">{th('areasTitle')} <span className="font-sans text-sm text-gray-400">{areas.length}</span></h2>
          {areas.length === 0 ? (
            <p className="text-sm text-gray-400">{th('noAreas')}</p>
          ) : (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              {areas.map((a) => {
                const room = roomById.get(a.id)
                const setting = settingByRoom.get(a.id)
                const line = room ? capacityLine(room, setting?.mode ?? null, a.chairs, guestTotal ?? 0, setting?.override_load ?? null, tcap) : null
                // "No limit set by the venue" is the normal case for many venues, so it is not worth a line.
                const shown = line && line.state !== 'unknown' ? line : null
                const tone = shown?.state === 'over' ? 'text-red-600' : shown?.state === 'acknowledged' || shown?.state === 'near' ? 'text-amber-700' : 'text-gray-500'
                return (
                  <li key={a.id}>
                    <Link href={`/editor/${projectId}?room=${a.id}`} className="group flex flex-wrap items-center gap-x-4 gap-y-0.5 px-4 py-2.5 text-sm hover:bg-gray-50">
                      <span className="w-44 shrink-0 truncate font-medium text-gray-900">{a.name}</span>
                      <span className="min-w-0 flex-1 basis-40 text-gray-500">{areaHint(a, ta)}</span>
                      {shown && <span className={`text-xs ${tone}`}>{shown.text}</span>}
                      <span aria-hidden className="text-gray-300 group-hover:text-gray-500">›</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {!viewOnly && (
          <ProjectVendors
            projectId={projectId}
            teamId={ctx.team.id}
            options={(vendorOptions ?? []) as { id: string; name: string }[]}
            addedIds={(vendorRows ?? []).map((r) => r.rental_company_id as string)}
            threads={(vendorThreadRows ?? []) as VendorThread[]}
          />
        )}

        {!viewOnly && (
          <div data-tour="couple-access">
            <CoupleAccessCard
              projectId={projectId}
              suggestion={usernameSuggestion}
              account={coupleRow ? { username: coupleRow.username as string, passwordSet: !!coupleRow.password_set_at, linkValidUntil: (coupleRow.invite_expires_at as string | null) ?? null } : null}
            />
          </div>
        )}

        {!viewOnly && <ProjectOrders
          projectId={projectId}
          teamId={ctx.team.id}
          items={(itemRows ?? []) as { id: string; name: string }[]}
          initialOrders={(orderRows ?? []) as DbStockOrder[]}
        />}

        {!viewOnly && (project.planner_id === ctx.planner.id || ctx.planner.role === 'manager' || ctx.planner.role === 'lead') && (
          <DeleteProjectSection projectId={projectId} title={projectTitle(project.couple_names, venueName)} />
        )}
      </div>
    </main>
  )
}
