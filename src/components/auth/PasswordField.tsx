'use client'

import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { passwordChecks } from '@/lib/passwordPolicy'

export const authInput = 'w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500/20'
export const authLabel = 'mb-1 block text-xs font-medium text-gray-600'
export const authButton = 'w-full rounded-xl bg-brand-600 py-2.5 text-sm font-medium text-white transition-colors hover:bg-brand-700 disabled:opacity-50'

/** A password input with a Show / Hide button. */
export function PasswordField({ label, value, onChange, name, autoComplete, required = true }: { label: string; value: string; onChange: (v: string) => void; name?: string; autoComplete: string; required?: boolean }) {
  const t = useTranslations('Password')
  const id = useId()
  const [shown, setShown] = useState(false)
  return (
    <div>
      <label htmlFor={id} className={authLabel}>{label}</label>
      <div className="relative">
        <input id={id} name={name} type={shown ? 'text' : 'password'} autoComplete={autoComplete} required={required} value={value} onChange={(e) => onChange(e.target.value)} className={authInput + ' pr-16'} />
        <button type="button" onClick={() => setShown((s) => !s)} aria-pressed={shown} className="absolute inset-y-0 right-2 my-auto h-7 rounded-lg px-2 text-xs text-gray-500 hover:bg-gray-100 hover:text-gray-800">
          {shown ? t('hide') : t('show')}
        </button>
      </div>
    </div>
  )
}

/** Live checklist of the password rules, plus "passwords match" once the second box has something in it. */
export function PasswordChecklist({ password, repeat }: { password: string; repeat?: string }) {
  const t = useTranslations('Password')
  const c = passwordChecks(password)
  const items: [boolean, string][] = [
    [c.length, t('checkLength')],
    [c.upper, t('checkUpper')],
    [c.digit, t('checkDigit')],
    [c.special, t('checkSpecial')],
  ]
  if (repeat !== undefined && repeat !== '') items.push([repeat === password, t('checkMatch')])
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]" aria-live="polite">
      {items.map(([ok, text]) => (
        <li key={text} className={`flex items-center gap-1.5 ${ok ? 'text-emerald-700' : 'text-gray-400'}`}>
          <span aria-hidden className={`flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px] ${ok ? 'bg-emerald-100' : 'bg-gray-100'}`}>{ok ? '✓' : ''}</span>
          {text}
        </li>
      ))}
    </ul>
  )
}
