'use client'

import { useState, type FormEvent } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { resolveUserRole } from '@/lib/supabase/role'
import { REMEMBER_COOKIE, REMEMBER_COOKIE_MAX_AGE } from '@/lib/supabase/rememberMe'
import AuthShell from '@/components/auth/AuthShell'
import { PasswordField, authButton, authInput, authLabel } from '@/components/auth/PasswordField'
import { reconcileLanguageAtSignIn } from '@/lib/languageSync'
import { loginEmail } from '@/lib/couple'

export function LoginForm() {
  const t = useTranslations('Login')
  const router = useRouter()
  const searchParams = useSearchParams()
  const [email, setEmail] = useState(() => searchParams.get('username') ?? '')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsLoading(true)

    // Set the marker BEFORE signing in: the auth cookies written by
    // signInWithPassword read it to decide persistent vs session-only.
    document.cookie = rememberMe
      ? `${REMEMBER_COOKIE}=1; Path=/; Max-Age=${REMEMBER_COOKIE_MAX_AGE}; SameSite=Lax`
      : `${REMEMBER_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`

    // Couples sign in with a username; everyone else with their email (see lib/couple).
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: loginEmail(email),
      password,
    })

    if (signInError || !data.user) {
      setError(t('errorBadCredentials'))
      setIsLoading(false)
      return
    }

    const { role, redirectPath } = await resolveUserRole(supabase, data.user.id)

    if (!role) {
      setError(t('errorNoProfile'))
      await supabase.auth.signOut()
      setIsLoading(false)
      return
    }

    // A language picked on this screen is saved to the account; otherwise the account's language is applied.
    await reconcileLanguageAtSignIn(data.user.id)
    router.push(searchParams.get('redirectTo') ?? redirectPath)
    router.refresh()
  }

  return (
    <AuthShell tagline={t('tagline')}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-gray-900">{t('welcome')}</h1>
          <p className="mt-1 text-sm text-gray-500">{t('subtitle')}</p>
        </div>

        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {searchParams.get('error') === 'unauthorized' && !error && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">{t('unauthorized')}</p>
        )}
        {searchParams.get('joined') === '1' && !error && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{t('joined')}</p>
        )}

        <div>
          <label htmlFor="login-user" className={authLabel}>{t('emailOrUsername')}</label>
          <input
            id="login-user"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={authInput}
          />
          <p className="mt-1 text-[11px] text-gray-400">{t('usernameHint')}</p>
        </div>

        <PasswordField label={t('password')} value={password} onChange={setPassword} autoComplete="current-password" />

        <label className="flex select-none items-center gap-2 text-sm text-gray-600" title={rememberMe ? t('staysSignedIn') : t('signsOutOnClose')}>
          <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} className="rounded border-gray-300" />
          {t('rememberMe')}
        </label>

        <button type="submit" disabled={isLoading} className={authButton}>
          {isLoading ? t('signingIn') : t('signIn')}
        </button>
      </form>
    </AuthShell>
  )
}
