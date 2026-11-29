import Link from 'next/link'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import TeamManager from './TeamManager'
import { getPlannerContext, type PlannerRole } from '@/lib/supabase/plannerContext'
import { getTranslations } from 'next-intl/server'
import { Avatar, RoleBadge } from './TeamBits'

/**
 * My Team (Phase 22a/22b). Everyone sees the roster; the manager also gets
 * invite links, pending invites, and per-member role/remove controls. Team
 * name and currency are edited in Settings, per the spec.
 */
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

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900">{ctx.team.name}</h1>
            <p className="mt-0.5 text-sm text-gray-500">
              {t('members', { count: roster.length, currency: ctx.team.currency })}
            </p>
          </div>
          {isManager && (
            <Link href="/planner/settings" className="shrink-0 text-sm text-gray-500 hover:text-gray-900">
              {t('teamSettings')}
            </Link>
          )}
        </div>

        {isManager ? (
          <TeamManager
            meId={ctx.planner.id}
            members={roster.map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role as PlannerRole }))}
            invites={(invites ?? []) as { id: string; role: 'lead' | 'member'; expires_at: string; token: string }[]}
            origin={origin}
          />
        ) : (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            {roster.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={m.name} />
                  <div className="min-w-0">
                    <p className="truncate text-gray-900">
                      {m.name}
                      {m.id === ctx.planner.id && <span className="ml-2 text-xs text-gray-400">{t('you')}</span>}
                    </p>
                    <p className="truncate text-xs text-gray-400">{m.email}</p>
                  </div>
                </div>
                <RoleBadge role={m.role as PlannerRole} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  )
}
