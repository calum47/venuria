'use client'

import { createContext, useContext, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { input } from './documentUi'

/** The team's vendors, provided by PaymentsApp: names to pick from and a way to add a new one. Without it the field is plain text. */
export type TeamVendorsValue = {
  names: string[]
  add: (name: string) => Promise<void>
  /** Adds the name to the list when it is not there yet (any letter case); no-op otherwise. */
  ensure: (name: string) => Promise<void>
}
export const TeamVendorNamesContext = createContext<TeamVendorsValue | null>(null)

/** Vendor field: free text with a dropdown of the team's vendors. A new name typed here is kept as typed. */
export function VendorCombo({
  id,
  value,
  onChange,
  className,
  maxLength = 120,
}: {
  id?: string
  value: string
  onChange: (v: string) => void
  className?: string
  maxLength?: number
}) {
  const t = useTranslations('Pay')
  const ctx = useContext(TeamVendorNamesContext)
  const names = useMemo(() => ctx?.names ?? [], [ctx])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const typed = value.trim().toLowerCase()
  const exact = names.some((n) => n.trim().toLowerCase() === typed)
  // Once the text equals a vendor, show the whole list again so another can be picked.
  const shown = useMemo(
    () => (typed === '' || exact ? names : names.filter((n) => n.toLowerCase().includes(typed))),
    [names, typed, exact],
  )
  const canAdd = !!ctx && typed !== '' && !exact
  const hasList = shown.length > 0 || canAdd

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
        maxLength={maxLength}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && hasList}
        aria-controls={id ? `${id}-list` : undefined}
        className={`${input} w-full ${className ?? ''}`}
      />
      {open && hasList && (
        <ul id={id ? `${id}-list` : undefined} role="listbox" className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-auto rounded-xl border border-gray-200 bg-white p-1 shadow-lg">
          {shown.map((n) => (
            <li key={n} role="option" aria-selected={n === value}>
              <button
                type="button"
                onClick={() => {
                  onChange(n)
                  setOpen(false)
                }}
                className="w-full truncate rounded-lg px-3 py-1.5 text-left text-sm text-gray-800 hover:bg-gray-50"
              >
                {n}
              </button>
            </li>
          ))}
          {failed && <li role="alert" className="px-3 py-1.5 text-xs text-red-600">{t('somethingWrong')}</li>}
          {canAdd && (
            <li role="option" aria-selected={false}>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true)
                  setFailed(false)
                  try {
                    await ctx!.add(value.trim())
                  } catch {
                    setFailed(true)
                  } finally {
                    setBusy(false)
                  }
                }}
                className="w-full rounded-lg px-3 py-1.5 text-left text-sm text-brand-700 hover:bg-brand-50"
              >
                + {t('vendorAddToList', { label: value.trim() })}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
