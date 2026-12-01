'use client'

import { useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'

const ROLES = ['planner', 'venue', 'rental', 'other'] as const
const field =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25'

export function DemoForm() {
  const t = useTranslations('Landing')
  const locale = useLocale()
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error' | 'invalid'>('idle')

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setState('sending')
    try {
      const response = await fetch('/api/demo-request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: form.get('name'),
          email: form.get('email'),
          role: form.get('role'),
          company: form.get('company'),
          message: form.get('message'),
          website: form.get('website'),
          consent: form.get('consent') === 'on',
          locale,
        }),
      })
      setState(response.ok ? 'done' : response.status === 400 ? 'invalid' : 'error')
    } catch {
      setState('error')
    }
  }

  if (state === 'done') {
    return <p className="rounded-xl border border-brand-200 bg-brand-50 p-6 text-center text-sm text-brand-800">{t('formThanks')}</p>
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-2xl border border-brand-100 bg-white p-6 shadow-md">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-gray-700">
          {t('formName')}
          <input name="name" required maxLength={120} autoComplete="name" className={`${field} mt-1`} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          {t('formEmail')}
          <input name="email" type="email" required maxLength={254} autoComplete="email" className={`${field} mt-1`} />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-gray-700">
          {t('formRole')}
          <select name="role" required defaultValue="planner" className={`${field} mt-1`}>
            {ROLES.map((r) => (
              <option key={r} value={r}>{t(`formRole_${r}`)}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-700">
          {t('formCompany')}
          <input name="company" maxLength={160} autoComplete="organization" className={`${field} mt-1`} />
        </label>
      </div>
      <label className="block text-sm font-medium text-gray-700">
        {t('formMessage')}
        <textarea name="message" rows={3} maxLength={2000} className={`${field} mt-1`} />
      </label>
      {/* Honeypot: hidden from people, bots tend to fill it in */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="flex items-start gap-2 text-xs text-gray-600">
        <input name="consent" type="checkbox" required className="mt-0.5" />
        {t('formConsent')}
      </label>
      {state === 'invalid' && <p className="text-sm text-red-600">{t('formInvalid')}</p>}
      {state === 'error' && <p className="text-sm text-red-600">{t('formError')}</p>}
      <button
        type="submit"
        disabled={state === 'sending'}
        className="inline-flex w-full items-center justify-center rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500/40 disabled:opacity-60"
      >
        {state === 'sending' ? t('formSending') : t('formSend')}
      </button>
    </form>
  )
}
