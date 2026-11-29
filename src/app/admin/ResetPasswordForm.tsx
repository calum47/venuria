'use client'

import { useState, type FormEvent } from 'react'
import { passwordProblem } from '@/lib/passwordPolicy'
import { useTranslations } from 'next-intl'
import { card, field, labelCls, hintCls, primary, heading, Feedback, InfoNote } from './adminUi'

export type ResettableAccount = { userId: string; label: string }

/** Admin: set a temporary password on an account whose owner has forgotten theirs. */
export function ResetPasswordForm({ accounts }: { accounts: ResettableAccount[] }) {
  const t = useTranslations('Admin')
  const tp = useTranslations('Password')
  const [userId, setUserId] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    const problem = passwordProblem(password, tp)
    if (problem) return setError(problem)
    const account = accounts.find((a) => a.userId === userId)
    if (!account) return setError(t('chooseAnAccount'))

    setIsLoading(true)
    const res = await fetch('/api/admin/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, password }),
    })
    const data = await res.json().catch(() => ({}))
    setIsLoading(false)

    if (!res.ok) return setError(data.error ?? t('somethingWentWrong'))
    setSuccess(t('temporaryPasswordSetForAccount', { account: account.label }))
    setPassword('')
  }

  return (
    <form onSubmit={handleSubmit} className={`${card} space-y-3`}>
      <div className="space-y-1">
        <h2 className={heading}>{t('resetAPassword')}</h2>
        <InfoNote label={t('howItWorks')}><p>{t('resetHelp')}</p></InfoNote>
      </div>
      <Feedback error={error} success={success} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className={labelCls}>{t('account')}</label>
          <select required value={userId} onChange={(e) => setUserId(e.target.value)} className={field}>
            <option value="">{t('chooseAnAccount2')}</option>
            {accounts.map((a) => (
              <option key={a.userId} value={a.userId}>{a.label}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className={labelCls}>{t('temporaryPassword')}</label>
          {/* Plain text on purpose: you need to read it back to hand it over */}
          <input type="text" required autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} className={`${field} font-mono`} />
        </div>
      </div>
      <p className={hintCls}>{tp('hint')}</p>
      <div className="flex justify-end">
        <button type="submit" disabled={isLoading} className={primary}>{isLoading ? t('setting') : t('setTemporaryPassword')}</button>
      </div>
    </form>
  )
}
