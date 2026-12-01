import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { InviteCard, Roster, type Invite, type Member } from './TeamManager'
import TeamDetails from './TeamDetails'
import { getPlannerContext, type PlannerRole } from '@/lib/supabase/plannerContext'
import { getTranslations } from 'next-intl/server'

/** My Team. Everyone sees the roster and the team details; the manager also gets invite links, role/remove controls and edits the team details (moved here from Settings). */
export default async function TeamPage() {
  const t = await getTranslations('Team')
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) {
    return (
      <main className="px-4 py-10 sm:px-6">
        <p className="text-sm text-red-600">{t('noPlannerAccountLinkedTo')}</p>
      </main>
    )
  }

  // planner_read_teammates RLS scopes this to the caller's own team.
  const { data: members } = await supabase
    .from('planners')
    .select('id, name, email, role, created_at')
    .eq('team_id', ctx.team.id)
    .order('created_at')

  // Manager-only data: RLS returns nothing for anyone else, so no branching needed.
  const { data: invites } = ctx.planner.role === 'manager'
    ? await supabase
        .from('team_invites')
        .select('id, role, expires_at, token')
        .eq('team_id', ctx.team.id)
        .is('used_at', null)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
    : { data: [] }

  // Absolute origin for the invite links, from the request itself so it's
  // right in local dev and production without an env var.
  const h = await headers()
  const proto = h.get('x-forwarded-proto') ?? 'https'
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? ''
  const origin = `${proto}://${host}`

  const order: Record<PlannerRole, number> = { manager: 0, lead: 1, member: 2 }
  const roster = [...(members ?? [])].sort(
    (a, b) => order[a.role as PlannerRole] - order[b.role as PlannerRole] || a.name.localeCompare(b.name),
  )

  const isManager = ctx.planner.role === 'manager'
  const list: Member[] = roster.map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role as PlannerRole, joined: m.created_at ?? null }))

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{t('pageEyebrow')}</p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight text-gray-900">{ctx.team.name}</h1>
          <p className="mt-1 text-sm text-gray-500">{t('members', { count: roster.length, currency: ctx.team.currency })}</p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
          <div className="space-y-5">
            <Roster meId={ctx.planner.id} members={list} canManage={isManager} />
            {isManager && (
              <InviteCard origin={origin} invites={(invites ?? []) as Invite[]} />
            )}
          </div>
          <TeamDetails team={ctx.team} canEdit={isManager} />
        </div>
      </div>
    </main>
  )
}
