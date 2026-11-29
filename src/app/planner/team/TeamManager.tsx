'use client'

import { useState, useTransition } from 'react'
import { createInvite, revokeInvite, setMemberRole, removeMember } from './actions'
import type { PlannerRole } from '@/lib/supabase/plannerContext'
import { useLocale } from 'next-intl'
import { INTL_TAG, type Locale } from '@/i18n/config'
import { useTranslations } from 'next-intl'
import { Avatar, RoleBadge } from './TeamBits'

type Member = { id: string; name: string; email: string; role: PlannerRole }
type Invite = { id: string; role: 'lead' | 'member'; expires_at: string; token: string }

type Props = {
  meId: string
  members: Member[]
  invites: Invite[]
  origin: string
}

const card = 'rounded-2xl border border-gray-200 bg-white shadow-sm'

/** The manager's view: one roster with role and remove controls on each row, then the invite card. */
export default function TeamManager({ meId, members, invites, origin }: Props) {
  return (
    <div className="space-y-5">
      <Roster meId={meId} members={members} />
      <InviteCard origin={origin} invites={invites} />
    </div>
  )
}

function Roster({ meId, members }: { meId: string; members: Member[] }) {
  const t = useTranslations('Team')
  const tc = useTranslations('Common')
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const run = (action: (fd: FormData) => Promise<{ error?: string }>) => (fd: FormData) => {
    setError(null)
    startTransition(async () => {
      const r = await action(fd)
      if (r.error) setError(r.error)
    })
  }

  return (
    <section className={`${card} overflow-hidden`}>
      <ul className="divide-y divide-gray-100">
        {members.map((m) => {
          const editable = m.id !== meId && m.role !== 'manager'
          return (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={m.name} />
                <div className="min-w-0">
                  <p className="truncate text-gray-900">
                    {m.name}
                    {m.id === meId && <span className="ml-2 text-xs text-gray-400">{t('you')}</span>}
                  </p>
                  <p className="truncate text-xs text-gray-400">{m.email}</p>
                </div>
              </div>
              {editable ? (
                <div className="flex shrink-0 items-center gap-3">
                  <form action={run(setMemberRole)}>
                    <input type="hidden" name="plannerId" value={m.id} />
                    <select
                      key={m.role}
                      name="role"
                      defaultValue={m.role}
                      onChange={(e) => e.currentTarget.form?.requestSubmit()}
                      disabled={isPending}
                      aria-label={t('role')}
                      className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs text-gray-700"
                    >
                      <option value="member">{t('member')}</option>
                      <option value="lead">{t('lead')}</option>
                    </select>
                  </form>
                  <form
                    action={run(removeMember)}
                    onSubmit={(e) => { if (!confirm(t('removeNameFromTheTeam', { name: m.name }))) e.preventDefault() }}
                  >
                    <input type="hidden" name="plannerId" value={m.id} />
                    <button type="submit" disabled={isPending} title={t('removingSomeoneMovesThemTo')} className="text-xs text-gray-400 hover:text-red-600">{tc('remove')}</button>
                  </form>
                </div>
              ) : (
                <RoleBadge role={m.role} />
              )}
            </li>
          )
        })}
      </ul>
      {error && <p className="border-t border-gray-100 px-4 py-2 text-xs text-red-600">{error}</p>}
    </section>
  )
}

function InviteCard({ origin, invites }: { origin: string; invites: Invite[] }) {
  const t = useTranslations('Team')
  const tc = useTranslations('Common')
  const tRoles = useTranslations('Roles')
  const locale = useLocale() as Locale
  const [isPending, startTransition] = useTransition()
  const [role, setRole] = useState<'member' | 'lead'>('member')
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const submit = (fd: FormData) => {
    setError(null)
    setLink(null)
    setCopied(false)
    startTransition(async () => {
      const r = await createInvite(fd)
      if (r.error) setError(r.error)
      else if (r.token) setLink(`${origin}/join/${r.token}`)
    })
  }

  const copy = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setError(t('couldnTCopySelectThe'))
    }
  }

  const revoke = (fd: FormData) => startTransition(async () => { await revokeInvite(fd) })

  const pill = (on: boolean) => `rounded-full border px-3 py-1 text-xs ${on ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`

  return (
    <section className={`${card} space-y-3 p-5`}>
      <div>
        <h2 className="text-base font-medium text-gray-900">{t('inviteAColleague')}</h2>
        <p className="mt-0.5 text-xs text-gray-400">{t('oneTimeLinkValid7')}</p>
      </div>

      <form action={submit} className="space-y-2">
        <input type="hidden" name="role" value={role} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">{t('theyJoinAs')}</span>
          <button type="button" aria-pressed={role === 'member'} className={pill(role === 'member')} onClick={() => setRole('member')}>{t('member')}</button>
          <button type="button" aria-pressed={role === 'lead'} className={pill(role === 'lead')} onClick={() => setRole('lead')}>{t('lead')}</button>
          <span className="flex-1" />
          <button type="submit" disabled={isPending} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40">
            {isPending ? tc('creating') : t('createInviteLink')}
          </button>
        </div>
        <p className="text-[11px] text-gray-400">{role === 'member' ? t('memberDesc') : t('leadDesc')}</p>
      </form>

      {error && <p className="text-xs text-red-600">{error}</p>}
      {link && (
        <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
          <input readOnly value={link} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 bg-transparent font-mono text-xs text-gray-700 outline-none" />
          <button onClick={copy} className="shrink-0 text-xs text-brand-700 hover:underline">{copied ? t('copied') : t('copy')}</button>
        </div>
      )}

      {invites.length > 0 && (
        <div className="border-t border-gray-100 pt-3">
          <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('pendingInvites', { count: invites.length })}</p>
          <ul className="divide-y divide-gray-100">
            {invites.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2 text-xs">
                <span className="w-12 shrink-0 text-gray-600">{tRoles(i.role)}</span>
                <input readOnly value={`${origin}/join/${i.token}`} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-lg bg-gray-50 px-2 py-1 font-mono text-gray-500 outline-none" />
                <span className="hidden shrink-0 text-gray-400 sm:inline">{t('expires', { date: new Date(i.expires_at).toLocaleDateString(INTL_TAG[locale]) })}</span>
                <form action={revoke}>
                  <input type="hidden" name="inviteId" value={i.id} />
                  <button type="submit" disabled={isPending} className="text-gray-400 hover:text-red-600">{t('revoke')}</button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
