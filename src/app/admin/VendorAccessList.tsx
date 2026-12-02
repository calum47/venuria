'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { setVendorAccess } from './actions'
import { card, heading, InfoNote } from './adminUi'

export type VendorAccessRow = {
  id: string
  name: string
  /** Logins linked to this company (name — email), if any. */
  logins: string[]
  isVendor: boolean
  hasVendorStock: boolean
}

/**
 * One row per vendor / rental company with two switches:
 *  - Vendor: the Vendor tag (Planner ⇄ Vendor switch and Vendor page).
 *  - Vendor stock: the tables & chairs it rents out (not the team's retail stock, "Team stock").
 * Switching off only hides; the data stays and ticking again restores it.
 */
export function VendorAccessList({ rows }: { rows: VendorAccessRow[] }) {
  const t = useTranslations('Admin')
  const [state, setState] = useState(() => new Map(rows.map((r) => [r.id, { isVendor: r.isVendor, hasVendorStock: r.hasVendorStock }])))
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const change = async (id: string, patch: Partial<{ isVendor: boolean; hasVendorStock: boolean }>) => {
    const prev = state.get(id)!
    const next = { ...prev, ...patch }
    setError(null)
    setBusy(id)
    setState((m) => new Map(m).set(id, next))
    const res = await setVendorAccess(id, next.isVendor, next.hasVendorStock)
    setBusy(null)
    if (res.error) {
      setState((m) => new Map(m).set(id, prev))
      setError(res.error)
    }
  }

  const pill = (on: boolean, dim = false) => `rounded-full border px-3 py-1 text-xs ${on ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'} ${dim ? 'opacity-40' : ''} disabled:cursor-default`

  return (
    <section className={`${card} space-y-3`}>
      <div className="space-y-1">
        <h2 className={heading}>{t('vendorAccess')}</h2>
        <InfoNote label={t('howItWorks')}><p>{t('vendorAccessHelp')}</p></InfoNote>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <ul className="divide-y divide-gray-100">
        {rows.map((r) => {
          const s = state.get(r.id)!
          const disabled = busy === r.id
          return (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
              <div className="min-w-0">
                <p className="text-sm text-gray-900">{r.name}</p>
                <p className="text-xs text-gray-400">{r.logins.length > 0 ? r.logins.join(' · ') : t('noLoginLinked')}</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" aria-pressed={s.isVendor} disabled={disabled} onClick={() => change(r.id, { isVendor: !s.isVendor })} className={pill(s.isVendor)}>
                  {s.isVendor && '✓ '}{t('vendorTag')}
                </button>
                <button
                  type="button"
                  aria-pressed={s.hasVendorStock}
                  disabled={disabled || !s.isVendor}
                  title={s.isVendor ? undefined : t('vendorStockNeedsTag')}
                  onClick={() => change(r.id, { hasVendorStock: !s.hasVendorStock })}
                  className={pill(s.hasVendorStock, !s.isVendor)}
                >
                  {s.hasVendorStock && '✓ '}{t('vendorStock')}
                </button>
              </div>
            </li>
          )
        })}
        {rows.length === 0 && <li className="py-2 text-sm text-gray-400">{t('noRentalCompaniesYet')}</li>}
      </ul>
    </section>
  )
}
