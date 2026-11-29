'use client'

import { useState, useTransition } from 'react'
import { supabase } from '@/lib/supabase/client'
import { updateMyName, updateMyTeam } from './actions'
import type { PlannerRole } from '@/lib/supabase/plannerContext'
import type { PdfStyle } from '@/lib/pdfExport/style'
import ExportStyleCard from './ExportStyleCard'
import { passwordProblem } from '@/lib/passwordPolicy'
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher'
import StartTourButton from '@/components/tour/StartTourButton'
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

const field = 'w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 disabled:bg-gray-50 disabled:text-gray-500'
const primary = 'rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-40'

export default function SettingsForms({ plannerName, email, plannerCode, role, team, exports }: Props) {
  const t = useTranslations('Settings')
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2 lg:items-stretch">
        <div className="flex flex-col gap-5">
          <AccountCard initial={plannerName} email={email} plannerCode={plannerCode} />
          <Card title={t('preferences')} className="flex-1">
            <div className="divide-y divide-gray-100">
              <div className="flex items-center justify-between gap-4 pb-3">
                <p className="text-sm text-gray-900" title={t('languageHelp')}>{t('language')}</p>
                <LanguageSwitcher />
              </div>
              <div className="flex items-center justify-between gap-4 pt-3">
                <div>
                  <p className="text-sm text-gray-900">{t('tutorial')}</p>
                  <p className="text-xs text-gray-400">{t('aShortGuidedTourOf')}</p>
                </div>
                <StartTourButton />
              </div>
            </div>
          </Card>
        </div>
        <TeamForm team={team} canEdit={role === 'manager'} />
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

function Card({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm ${className}`}>
      <h2 className="text-base font-medium text-gray-900">{title}</h2>
      {children}
    </section>
  )
}

function useAction(action: (fd: FormData) => Promise<{ error?: string }>) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const run = (fd: FormData) => {
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const r = await action(fd)
      if (r.error) setError(r.error)
      else setSaved(true)
    })
  }
  return { run, isPending, error, saved }
}

function AccountCard({ initial, email, plannerCode }: { initial: string; email: string | null; plannerCode: string | null }) {
  const t = useTranslations('Settings')
  const tc = useTranslations('Common')
  const { run, isPending, error, saved } = useAction(updateMyName)
  const [pwOpen, setPwOpen] = useState(false)
  const [pwDone, setPwDone] = useState(false)
  return (
    <Card title={t('yourAccount')}>
      <p className="text-xs text-gray-400">
        {email}
        {plannerCode && <> · {t('plannerCode')} <span className="font-mono text-gray-600">{plannerCode}</span></>}
      </p>
      <form action={run} className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label className="text-xs text-gray-500">{tc('name')}</label>
          <input name="name" defaultValue={initial} required className={field} />
        </div>
        <button type="submit" disabled={isPending} className={primary}>
          {isPending ? tc('saving') : tc('save')}
        </button>
      </form>
      {error && <p className="text-xs text-red-600">{error}</p>}
      {saved && <p className="text-xs text-green-600">{t('saved')}</p>}

      <div className="border-t border-gray-100 pt-3">
        {!pwOpen ? (
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => { setPwOpen(true); setPwDone(false) }} className="text-sm text-gray-600 underline-offset-2 hover:text-gray-900 hover:underline">{t('changePassword')}</button>
            {pwDone && <span className="text-xs text-green-600">{t('passwordUpdated')}</span>}
          </div>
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

function TeamForm({ team, canEdit }: { team: { id: string; name: string; currency: string; companyName: string | null; contactEmail: string | null }; canEdit: boolean }) {
  const t = useTranslations('Settings')
  const tc = useTranslations('Common')
  const { run, isPending, error, saved } = useAction(updateMyTeam)
  return (
    <Card title={t('team')} className="flex flex-col">
      {!canEdit && <p className="text-xs text-gray-400">{t('onlyTheTeamManagerCan')}</p>}
      <form action={run} className="flex flex-1 flex-col space-y-3">
        <input type="hidden" name="teamId" value={team.id} />
        <div className="flex gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label className="text-xs text-gray-500">{t('teamName')}</label>
            <input name="name" defaultValue={team.name} required disabled={!canEdit} className={field} />
          </div>
          <div className="flex w-24 flex-col gap-1">
            <label className="text-xs text-gray-500">{t('currency')}</label>
            <input name="currency" defaultValue={team.currency} required maxLength={3} disabled={!canEdit} className={`${field} font-mono uppercase`} />
          </div>
        </div>
        <p className="border-t border-gray-100 pt-3 text-[11px] text-gray-400">{t('shownToGuestsOnThe')}</p>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">{t('companyName')}</label>
          <input name="companyName" defaultValue={team.companyName ?? ''} maxLength={120} placeholder={team.name} disabled={!canEdit} className={field} />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-gray-500">{t('contactEmailForGuestsData')}</label>
          <input name="contactEmail" type="email" defaultValue={team.contactEmail ?? ''} maxLength={200} placeholder="hello@yourcompany.com" disabled={!canEdit} className={field} />
        </div>
        {canEdit && (
          <div className="mt-auto flex items-center gap-3 pt-1">
            <button type="submit" disabled={isPending} className={primary}>{isPending ? tc('saving') : tc('save')}</button>
            {saved && <span className="text-xs text-green-600">{t('saved')}</span>}
          </div>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </form>
    </Card>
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
