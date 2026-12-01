'use client'

import { useState, useTransition } from 'react'
import { acceptInvite } from './actions'
import { passwordProblem } from '@/lib/passwordPolicy'
import { useTranslations } from 'next-intl'
import { PasswordChecklist, PasswordField, authButton, authInput, authLabel } from '@/components/auth/PasswordField'

export default function JoinForm({ token, teamName, roleLabel }: { token: string; teamName: string; roleLabel: string }) {
  const t = useTranslations('Join')
  const tc = useTranslations('Common')
  const tp = useTranslations('Password')
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')

  const submit = (fd: FormData) => {
    setError(null)
    const problem = passwordProblem(password, tp)
    if (problem) return setError(problem)
    if (password !== confirm) return setError(t('passwordsDonTMatch'))
    startTransition(async () => {
      const result = await acceptInvite(fd)
      if (result?.error) setError(result.error)
    })
  }

  return (
    <form action={submit} className="space-y-5">
      <input type="hidden" name="token" value={token} />
      <div>
        <h1 className="font-serif text-3xl font-semibold text-gray-900">{t('title', { team: teamName })}</h1>
        <p className="mt-1 text-sm text-gray-500">{t('invitedAs', { role: roleLabel })}</p>
      </div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div>
        <label htmlFor="join-name" className={authLabel}>{t('yourName')}</label>
        <input id="join-name" name="name" required minLength={2} autoComplete="name" className={authInput} />
      </div>
      <div>
        <label htmlFor="join-email" className={authLabel}>{tc('email')}</label>
        <input id="join-email" type="email" name="email" required autoComplete="email" className={authInput} />
      </div>
      <PasswordField label={tc('password')} name="password" value={password} onChange={setPassword} autoComplete="new-password" />
      <PasswordField label={t('confirmPassword')} value={confirm} onChange={setConfirm} autoComplete="new-password" />
      <PasswordChecklist password={password} repeat={confirm} />
      <button type="submit" disabled={isPending} className={authButton}>
        {isPending ? t('creatingYourAccount') : t('joinTeam')}
      </button>
    </form>
  )
}
