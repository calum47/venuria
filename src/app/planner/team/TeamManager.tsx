'use client'

import { useState, useTransition } from 'react'
import { createInvite, revokeInvite, setMemberRole, removeMember } from './actions'
import type { PlannerRole } from '@/lib/supabase/plannerContext'
import { useLocale, useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import { INTL_TAG, type Locale } from '@/i18n/config'
import { Avatar, RoleBadge, teamCard, teamPrimary } from './TeamBits'

export type Member = { id: string; name: string; email: string; role: PlannerRole; joined: string | null }
export type Invite = { id: string; role: 'lead' | 'member'; expires_at: string; token: string }

/** The member list. The manager also gets a Member / Lead switch and Remove on everyone but themselves. */
export function Roster({ meId, members, canManage }: { meId: string; members: Member[]; canManage: boolean }) {
  const t = useTranslations('Team')
  const tc = useTranslations('Common')
  const tRoles = useTranslations('Roles')
  const tip = useTranslations('Tips')
  const locale = useLocale() as Locale
  const [isPending, startTransition] = useTransition()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = (id: string, action: (fd: FormData) => Promise<{ error?: string }>, fields: Record<string, string>) => {
    setError(null)
    setBusyId(id)
    const fd = new FormData()
    for (const [k, v] of Object.entries(fields)) fd.set(k, v)
    startTransition(async () => {
      const r = await action(fd)
      if (r.error) setError(r.error)
      setBusyId(null)
      setConfirmId(null)
    })
  }

  const joined = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(INTL_TAG[locale], { month: 'short', year: 'numeric' }) : null)
  const seg = (on: boolean) => `px-3 py-1 text-xs transition-colors ${on ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`

  return (
    <section className={`${teamCard} overflow-hidden`}>
      <header className="flex items-baseline gap-2 border-b border-gray-100 px-5 py-3.5">
        <h2 className="flex items-center gap-2 text-xl text-gray-900">{t('membersTitle')}<InfoTip text={tip('teamMembers')} /></h2>
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs tabular-nums text-gray-600">{members.length}</span>
      </header>
      <ul className="divide-y divide-gray-100">
        {members.map((m) => {
          const editable = canManage && m.id !== meId && m.role !== 'manager'
          const busy = isPending && busyId === m.id
          return (
            <li key={m.id} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 ${busy ? 'opacity-60' : ''}`}>
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar name={m.name} role={m.role} />
                <div className="min-w-0">
                  <p className="flex items-center gap-2 truncate text-sm font-medium text-gray-900">
                    {m.name}
                    {m.id === meId && <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] font-normal text-gray-500">{t('you')}</span>}
                  </p>
                  <p className="truncate text-xs text-gray-500">
                    {m.email}
                    {joined(m.joined) && <span className="text-gray-400"> · {t('joined', { date: joined(m.joined)! })}</span>}
                  </p>
                </div>
              </div>
              {editable ? (
                confirmId === m.id ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="hidden text-xs text-gray-500 sm:inline">{t('removeNameFromTheTeam', { name: m.name })}</span>
                    <button type="button" disabled={busy} onClick={() => run(m.id, removeMember, { plannerId: m.id })} className="rounded-full bg-red-600 px-3 py-1 text-xs text-white hover:bg-red-700 disabled:opacity-50">{tc('remove')}</button>
                    <button type="button" disabled={busy} onClick={() => setConfirmId(null)} className="rounded-full px-2 py-1 text-xs text-gray-500 hover:bg-gray-100">{tc('cancel')}</button>
                  </div>
                ) : (
                  <div className="flex shrink-0 items-center gap-2">
                    <div role="radiogroup" aria-label={t('role')} className="flex overflow-hidden rounded-full border border-gray-200">
                      {(['member', 'lead'] as const).map((r) => (
                        <button
                          key={r}
                          type="button"
                          role="radio"
                          aria-checked={m.role === r}
                          disabled={busy || m.role === r}
                          onClick={() => run(m.id, setMemberRole, { plannerId: m.id, role: r })}
                          className={seg(m.role === r)}
                        >
                          {tRoles(r)}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmId(m.id)}
                      title={t('removingSomeoneMovesThemTo')}
                      aria-label={`${tc('remove')} ${m.name}`}
                      className="rounded-full p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden>
                        <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                      </svg>
                    </button>
                  </div>
                )
              ) : (
                <RoleBadge role={m.role} />
              )}
            </li>
          )
        })}
      </ul>
      {error && <p role="alert" className="border-t border-gray-100 bg-red-50 px-5 py-2 text-xs text-red-700">{error}</p>}
      <dl className="grid gap-x-4 gap-y-1.5 border-t border-gray-100 bg-gray-50/60 px-5 py-3 text-xs sm:grid-cols-3">
        {(['manager', 'lead', 'member'] as const).map((r) => (
          <div key={r}>
            <dt className="font-medium text-gray-700">{tRoles(r)}</dt>
            <dd className="text-gray-500">{t(`${r}Desc`)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/** Manager only: make a one-time join link, and see / copy / revoke the ones not used yet. */
export function InviteCard({ origin, invites }: { origin: string; invites: Invite[] }) {
  const t = useTranslations('Team')
  const tc = useTranslations('Common')
  const tRoles = useTranslations('Roles')
  const locale = useLocale() as Locale
  const [isPending, startTransition] = useTransition()
  const [role, setRole] = useState<'member' | 'lead'>('member')
  const [error, setError] = useState<string | null>(null)
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const create = () => {
    setError(null)
    setLink(null)
    setCopied(null)
    const fd = new FormData()
    fd.set('role', role)
    startTransition(async () => {
      const r = await createInvite(fd)
      if (r.error) setError(r.error)
      else if (r.token) setLink(`${origin}/join/${r.token}`)
    })
  }

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(url)
    } catch {
      setError(t('couldnTCopySelectThe'))
    }
  }

  const revoke = (id: string) => {
    const fd = new FormData()
    fd.set('inviteId', id)
    startTransition(async () => {
      await revokeInvite(fd)
    })
  }

  const option = (r: 'member' | 'lead') => (
    <button
      key={r}
      type="button"
      role="radio"
      aria-checked={role === r}
      onClick={() => setRole(r)}
      className={`flex flex-1 items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${role === r ? 'border-brand-300 bg-brand-50' : 'border-gray-200 hover:bg-gray-50'}`}
    >
      <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${role === r ? 'border-brand-600' : 'border-gray-300'}`} aria-hidden>
        {role === r && <span className="h-2 w-2 rounded-full bg-brand-600" />}
      </span>
      <span>
        <span className="block text-sm font-medium text-gray-900">{tRoles(r)}</span>
        <span className="block text-xs text-gray-500">{t(`${r}Desc`)}</span>
      </span>
    </button>
  )

  return (
    <section className={`${teamCard} p-5`}>
      <h2 className="text-xl text-gray-900">{t('inviteAColleague')}</h2>
      <p className="mt-0.5 text-xs text-gray-500">{t('oneTimeLinkValid7')}</p>

      <p className="mb-1.5 mt-4 text-xs font-medium text-gray-600">{t('theyJoinAs')}</p>
      <div role="radiogroup" aria-label={t('theyJoinAs')} className="flex flex-col gap-2 sm:flex-row">
        {option('member')}
        {option('lead')}
      </div>
      <div className="mt-4 flex justify-end">
        <button type="button" onClick={create} disabled={isPending} className={teamPrimary}>
          {isPending ? tc('creating') : t('createInviteLink')}
        </button>
      </div>

      {error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      {link && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
          <p className="mb-1.5 text-xs font-medium text-emerald-800">{t('linkReady')}</p>
          <div className="flex items-center gap-2">
            <input readOnly value={link} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 font-mono text-xs text-gray-700 outline-none" />
            <button type="button" onClick={() => copy(link)} className="shrink-0 rounded-full bg-emerald-700 px-3 py-1.5 text-xs text-white hover:bg-emerald-800">
              {copied === link ? t('copied') : t('copy')}
            </button>
          </div>
        </div>
      )}

      {invites.length > 0 && (
        <div className="mt-5 border-t border-gray-100 pt-4">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('pendingInvites', { count: invites.length })}</p>
          <ul className="space-y-2">
            {invites.map((i) => {
              const url = `${origin}/join/${i.token}`
              return (
                <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-gray-200 px-3 py-2 text-xs">
                  <RoleBadge role={i.role} />
                  <span className="min-w-0 flex-1 truncate font-mono text-gray-500" title={url}>{url.replace(/^https?:\/\//, '')}</span>
                  <span className="text-gray-400">{t('expires', { date: new Date(i.expires_at).toLocaleDateString(INTL_TAG[locale], { day: 'numeric', month: 'short' }) })}</span>
                  <button type="button" onClick={() => copy(url)} className="text-brand-700 hover:underline">{copied === url ? t('copied') : t('copy')}</button>
                  <button type="button" onClick={() => revoke(i.id)} disabled={isPending} className="text-gray-400 hover:text-red-600 disabled:opacity-50">{t('revoke')}</button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
