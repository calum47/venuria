'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { setCouplePassword } from './actions'

const field = 'w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand-500/25'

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
    <form onSubmit={submit} className="space-y-4">
      <p className="text-center text-sm text-gray-600">{t('intro')}</p>
      <div className="space-y-1">
        <p className="text-xs text-gray-500">{t('username')}</p>
        <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm font-medium text-gray-900">{username}</p>
      </div>
      <label className="block space-y-1">
        <span className="text-xs text-gray-500">{t('newPassword')}</span>
        <input type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-gray-500">{t('repeatPassword')}</span>
        <input type="password" autoComplete="new-password" required value={repeat} onChange={(e) => setRepeat(e.target.value)} className={field} />
      </label>
      <p className="text-[11px] text-gray-500">{t('rules')}</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className="w-full rounded-lg bg-brand-600 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
        {busy ? t('saving') : t('save')}
      </button>
    </form>
  )
}
