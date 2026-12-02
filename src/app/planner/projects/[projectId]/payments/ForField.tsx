'use client'

import { createContext, useContext, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { DbUserPaymentLabel } from '@/types/db'
import { input } from './documentUi'

/** The signed-in user's saved "For" options (migration 084). Provided by PaymentsApp; the field works as plain text without it. */
export type PaymentLabelsValue = {
  options: DbUserPaymentLabel[]
  add: (label: string) => Promise<void>
  remove: (id: string) => Promise<void>
}
export const PaymentLabelsContext = createContext<PaymentLabelsValue | null>(null)

/**
 * "For" field: free text with a dropdown of the user's own saved options. Typing something new offers
 * "Add to my list" so it is there next time; the × on an option removes it from the list only
 * (payments already saved keep their text).
 */
export function ForField({
  id,
  value,
  onChange,
  placeholder,
  className,
}: {
  id: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
}) {
  const t = useTranslations('Pay')
  const labels = useContext(PaymentLabelsContext)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const options = useMemo(() => labels?.options ?? [], [labels])
  const typed = value.trim()
  const exact = options.some((o) => o.label.trim().toLowerCase() === typed.toLowerCase())
  // Once the text equals a saved option, show the whole list again so another can be picked.
  const shown = useMemo(
    () => (typed === '' || exact ? options : options.filter((o) => o.label.toLowerCase().includes(typed.toLowerCase()))),
    [options, typed, exact],
  )
  const canAdd = !!labels && typed !== '' && !exact
  const hasList = shown.length > 0 || canAdd

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    setFailed(false)
    try {
      await fn()
    } catch {
      // The text in the field is unaffected; say the list could not be changed.
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      ref={wrap}
      className="relative"
      onBlur={(e) => {
        if (!wrap.current?.contains(e.relatedTarget as Node | null)) setOpen(false)
      }}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
    >
      <input
        id={id}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        placeholder={placeholder}
        maxLength={120}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && hasList}
        aria-controls={`${id}-list`}
        className={`${input} w-full ${className ?? ''}`}
      />
      {open && hasList && (
        <ul id={`${id}-list`} role="listbox" className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-auto rounded-xl border border-gray-200 bg-white p-1 shadow-lg">
          {shown.map((o) => (
            <li key={o.id} role="option" aria-selected={o.label === value} className="flex items-center rounded-lg hover:bg-gray-50">
              <button
                type="button"
                onClick={() => {
                  onChange(o.label)
                  setOpen(false)
                }}
                className="min-w-0 flex-1 truncate px-3 py-1.5 text-left text-sm text-gray-800"
              >
                {o.label}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => labels!.remove(o.id))}
                aria-label={t('forRemoveOption', { label: o.label })}
                title={t('forRemoveOption', { label: o.label })}
                className="mr-1 shrink-0 rounded px-1.5 text-base leading-none text-gray-300 hover:text-red-600"
              >
                ×
              </button>
            </li>
          ))}
          {failed && <li role="alert" className="px-3 py-1.5 text-xs text-red-600">{t('somethingWrong')}</li>}
          {canAdd && (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => labels!.add(typed))}
                className="w-full rounded-lg px-3 py-1.5 text-left text-sm text-brand-700 hover:bg-brand-50"
              >
                + {t('forAddToList', { label: typed })}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
