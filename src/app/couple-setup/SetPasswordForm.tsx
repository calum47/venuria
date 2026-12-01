'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { setCouplePassword } from './actions'
import { PasswordChecklist, PasswordField, authButton, authLabel } from '@/components/auth/PasswordField'

export default function SetPasswordForm({ token, username }: { token: string; username: string }) {
  const t = useTranslations('CoupleSetup')
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== repeat) return setError(t('mismatch'))
    setError(null)
    setBusy(true)
    const res = await setCouplePassword(token, password)
    if (!res.ok) {
      setError(res.error)
      setBusy(false)
      return
    }
    router.push(`/login?username=${encodeURIComponent(res.username)}`)
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-gray-900">{t('title')}</h1>
        <p className="mt-1 text-sm text-gray-500">{t('intro')}</p>
      </div>
      <div>
        <p className={authLabel}>{t('username')}</p>
        <p className="rounded-xl bg-brand-50 px-3.5 py-2.5 text-sm font-medium text-brand-900">{username}</p>
        <p className="mt-1 text-[11px] text-gray-400">{t('usernameHint')}</p>
      </div>
      <PasswordField label={t('newPassword')} value={password} onChange={setPassword} autoComplete="new-password" />
      <PasswordField label={t('repeatPassword')} value={repeat} onChange={setRepeat} autoComplete="new-password" />
      <PasswordChecklist password={password} repeat={repeat} />
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className={authButton}>
        {busy ? t('saving') : t('save')}
      </button>
    </form>
  )
}
