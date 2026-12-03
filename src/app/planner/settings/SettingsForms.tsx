'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import { updateMyName } from './actions'
import type { PlannerRole } from '@/lib/supabase/plannerContext'
import type { PdfStyle } from '@/lib/pdfExport/style'
import ExportStyleCard from './ExportStyleCard'
import { passwordProblem } from '@/lib/passwordPolicy'
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher'
import StartTourButton from '@/components/tour/StartTourButton'
import ShowGuideButton from '@/components/onboarding/ShowGuideButton'
import { useTranslations } from 'next-intl'

type Props = {
  plannerName: string
  email: string | null
  plannerCode: string | null
  role: PlannerRole
  team: { id: string; name: string; currency: string; companyName: string | null; contactEmail: string | null }
  /** Only loaded for the manager, who is the only one who can change the export look. */
  exports: { style: PdfStyle; logoPath: string | null; projects: { id: string; title: string }[] } | null
}

const field = 'w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-gray-50 disabled:text-gray-500'
const primary = 'rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40'

export default function SettingsForms({ plannerName, email, plannerCode, role, team, exports }: Props) {
  const t = useTranslations('Settings')
  const tg = useTranslations('GettingStarted')
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <AccountCard initial={plannerName} email={email} plannerCode={plannerCode} role={role} />
        <div className="space-y-5">
          <Card title={t('preferences')}>
            <div className="divide-y divide-gray-100">
              <Row icon={<GlobeIcon />} title={t('language')} help={t('languageHelp')}>
                <LanguageSwitcher />
              </Row>
              <Row icon={<CompassIcon />} title={t('tutorial')} help={t('aShortGuidedTourOf')}>
                <StartTourButton />
              </Row>
              <Row icon={<CompassIcon />} title={tg('settingsTitle')} help={tg('settingsHelp')}>
                <ShowGuideButton />
              </Row>
            </div>
          </Card>
          <Link href="/planner/team" className="group flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition-colors hover:border-brand-200 hover:bg-brand-50/40">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700"><TeamIcon /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-gray-900">{team.name}</span>
              <span className="block text-xs text-gray-500">{role === 'manager' ? t('teamMovedManager') : t('teamMovedOther')}</span>
            </span>
            <span className="text-gray-400 transition-colors group-hover:text-brand-700" aria-hidden>→</span>
          </Link>
        </div>
      </div>
      {exports ? (
        <ExportStyleCard teamId={team.id} initialStyle={exports.style} initialLogoPath={exports.logoPath} projects={exports.projects} />
      ) : (
        <Card title={t('exportsLookAndLogo')}>
          <p className="text-xs text-gray-500">{t('exportLookAndLogoAre')}</p>
        </Card>
      )}
      <ComingLater />
    </div>
  )
}

function Row({ icon, title, help, children }: { icon: React.ReactNode; title: string; help?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-gray-900">{title}</p>
        {help && <p className="text-xs text-gray-500">{help}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

const iconProps = { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, className: 'h-4 w-4', 'aria-hidden': true }
function GlobeIcon() {
  return <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c2.5 2.7 3.5 5.7 3.5 9s-1 6.3-3.5 9c-2.5-2.7-3.5-5.7-3.5-9s1-6.3 3.5-9z" /></svg>
}
function CompassIcon() {
  return <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></svg>
}
function TeamIcon() {
  return <svg {...iconProps}><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5" /><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.3c1.6.7 2.7 2.3 3 4.7" /></svg>
}
function KeyIcon() {
  return <svg {...iconProps}><circle cx="8" cy="15" r="4" /><path d="M11 12l9-9M17 6l3 3" /></svg>
}

function Card({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm ${className}`}>
      <h2 className="text-xl text-gray-900">{title}</h2>
      {children}
    </section>
  )
}

function useAction(action: (fd: FormData) => Promise<{ error?: string }>, onOk?: () => void) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const run = (fd: FormData) => {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const r = await action(fd)
      if (r.error) setError(r.error)
      else {
        setSaved(true)
        onOk?.()
      }
    })
  }
  return { run, isPending, error, saved }
}

function AccountCard({ initial, email, plannerCode, role }: { initial: string; email: string | null; plannerCode: string | null; role: PlannerRole }) {
  const t = useTranslations('Settings')
  const tc = useTranslations('Common')
  const tRoles = useTranslations('Roles')
  const [name, setName] = useState(initial)
  const [savedName, setSavedName] = useState(initial)
  const { run, isPending, error, saved } = useAction(updateMyName, () => setSavedName(name))
  const [pwOpen, setPwOpen] = useState(false)
  const [pwDone, setPwDone] = useState(false)
  const [copied, setCopied] = useState(false)
  const initials = savedName.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?'
  const dirty = name.trim() !== savedName.trim()

  const copyCode = async () => {
    if (!plannerCode) return
    try {
      await navigator.clipboard.writeText(plannerCode)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {}
  }

  return (
    <Card title={t('yourAccount')}>
      <div className="flex items-center gap-3 rounded-xl bg-gray-50 p-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-600 text-base font-medium text-white" aria-hidden>{initials}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-gray-900">{savedName}</p>
          <p className="truncate text-xs text-gray-500">{email} · {tRoles(role)}</p>
        </div>
        {plannerCode && (
          <button type="button" onClick={copyCode} title={t('plannerCodeHelp')} className="shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-left hover:border-gray-300">
            <span className="block text-[10px] uppercase tracking-wide text-gray-400">{copied ? t('copiedCode') : t('plannerCode')}</span>
            <span className="block font-mono text-sm text-gray-800">{plannerCode}</span>
          </button>
        )}
      </div>

      <form action={run} className="space-y-1.5">
        <label htmlFor="acc-name" className="block text-xs font-medium text-gray-600">{tc('name')}</label>
        <div className="flex gap-2">
          <input id="acc-name" name="name" value={name} onChange={(e) => setName(e.target.value)} required className={field} />
          <button type="submit" disabled={isPending || !dirty} className={primary}>
            {isPending ? tc('saving') : tc('save')}
          </button>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        {saved && !dirty && <p className="text-xs text-green-700">{t('saved')}</p>}
      </form>

      <div className="border-t border-gray-100 pt-4">
        {!pwOpen ? (
          <Row icon={<KeyIcon />} title={t('password')} help={pwDone ? t('passwordUpdated') : t('passwordHelp')}>
            <button type="button" onClick={() => { setPwOpen(true); setPwDone(false) }} className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">{t('changePassword')}</button>
          </Row>
        ) : (
          <PasswordForm onDone={() => { setPwOpen(false); setPwDone(true) }} onCancel={() => setPwOpen(false)} />
        )}
      </div>
    </Card>
  )
}

function PasswordForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const t = useTranslations('Settings')
  const tp = useTranslations('Password')
  const tc = useTranslations('Common')
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!current) return setError(t('enterYourCurrentPassword'))
    const problem = passwordProblem(password, tp)
    if (problem) return setError(problem)
    if (password !== confirm) return setError(t('passwordsDonTMatch'))
    if (password === current) return setError(t('theNewPasswordMustBe'))
    setIsPending(true)
    // Runs against the browser session directly — no server round trip needed.
    // Supabase checks current_password itself (Auth setting "Require current password when updating").
    const { error: err } = await supabase.auth.updateUser({ password, current_password: current })
    setIsPending(false)
    if (err) return setError(err.message)
    onDone()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <p className="text-sm font-medium text-gray-900">{t('changePassword')}</p>
      <div className="flex flex-col gap-1">
        <label className="text-xs text-gray-500">{t('currentPassword')}</label>
        <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" className={field} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">{t('newPassword')}</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" className={field} />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">{tc('confirm')}</label>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" className={field} />
        </div>
      </div>
      <p className="text-[11px] text-gray-400">{tp('hint')}</p>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex items-center gap-2">
        <button type="submit" disabled={isPending} className={primary}>{isPending ? t('updating') : t('updatePassword')}</button>
        <button type="button" onClick={onCancel} className="text-sm text-gray-500 hover:text-gray-800">{tc('cancel')}</button>
      </div>
    </form>
  )
}

function ComingLater() {
  const t = useTranslations('Settings')
  return (
    <p className="px-1 text-xs text-gray-400">
      {t('darkModeDefaultLandingPage')}
    </p>
  )
}
