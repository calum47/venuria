'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { isUsername } from '@/lib/couple'
import { checkCoupleUsername, createCoupleAccount, newCoupleLink, removeCoupleAccount } from '../../coupleActions'

const input = 'rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900'
const btn = 'rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'

/** Project hub: the couple's joint login — create it, give them a set-password link, or remove it. */
export default function CoupleAccessCard({
  projectId,
  account,
  suggestion,
  embedded = false,
}: {
  /** Inside a collapsed hub row: no own title or card (the row has them). */
  embedded?: boolean
  projectId: string
  account: { username: string; passwordSet: boolean; linkValidUntil: string | null } | null
  suggestion: string
}) {
  const t = useTranslations('Couple')
  const router = useRouter()
  const [username, setUsername] = useState(suggestion)
  const [status, setStatus] = useState<'idle' | 'checking' | 'free' | 'taken' | 'invalid'>('idle')
  const [link, setLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)

  const check = async (value: string) => {
    if (!isUsername(value)) return setStatus('invalid')
    setStatus('checking')
    const r = await checkCoupleUsername(value)
    setStatus(!r.valid ? 'invalid' : r.free ? 'free' : 'taken')
  }

  const act = async (fn: () => Promise<{ ok: boolean; link?: string; error?: string }>) => {
    setError(null)
    setBusy(true)
    const r = await fn()
    setBusy(false)
    if (!r.ok) return setError(r.error ?? t('createFailed'))
    setLink(r.link ?? null)
    router.refresh()
  }

  const copy = async () => {
    if (!link) return
    await navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <section className={embedded ? 'space-y-3' : 'space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm'}>
      <div>
        {!embedded && <h2 className="text-lg font-medium text-gray-900">{t('title')}</h2>}
        <p className="text-xs text-gray-500">{t('intro')}</p>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      {account ? (
        <div className="space-y-2 text-sm">
          <p className="text-gray-700">
            {t('username')}: <span className="font-medium text-gray-900">{account.username}</span>
            <span className="ml-2 text-xs text-gray-500">{account.passwordSet ? t('passwordSet') : t('waitingForPassword')}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => act(() => newCoupleLink(projectId))} className={btn}>{account.passwordSet ? t('newPasswordLink') : t('newLink')}</button>
            {confirmRemove ? (
              <>
                <button type="button" disabled={busy} onClick={() => act(() => removeCoupleAccount(projectId))} className="rounded-lg bg-red-600 px-2.5 py-1 text-xs text-white">{t('removeConfirm')}</button>
                <button type="button" onClick={() => setConfirmRemove(false)} className={btn}>{t('keep')}</button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmRemove(true)} className="text-xs text-gray-400 hover:text-red-600">{t('remove')}</button>
            )}
          </div>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-start gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void act(() => createCoupleAccount(projectId, username))
          }}
        >
          <div className="space-y-1">
            <input
              value={username}
              onChange={(e) => { setUsername(e.target.value); setStatus('idle') }}
              onBlur={() => username.trim() && check(username.trim())}
              maxLength={40}
              aria-label={t('username')}
              placeholder={t('usernamePlaceholder')}
              className={`${input} w-64`}
            />
            <p className={`text-[11px] ${status === 'taken' || status === 'invalid' ? 'text-red-700' : status === 'free' ? 'text-green-700' : 'text-gray-500'}`}>
              {status === 'taken' ? t('usernameTaken') : status === 'invalid' ? t('usernameInvalid') : status === 'free' ? t('usernameFree') : status === 'checking' ? t('checking') : t('usernameHint')}
            </p>
          </div>
          <button type="submit" disabled={busy || status === 'taken' || status === 'invalid' || !username.trim()} className="rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50">{t('create')}</button>
        </form>
      )}

      {link && (
        <div className="space-y-1.5 rounded-lg border border-brand-200 bg-brand-50 p-3">
          <p className="text-xs text-brand-900">{t('linkIntro')}</p>
          <div className="flex gap-2">
            <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label={t('link')} className={`${input} min-w-0 flex-1 !text-xs`} />
            <button type="button" onClick={copy} className={btn}>{copied ? t('copied') : t('copy')}</button>
          </div>
        </div>
      )}
    </section>
  )
}
