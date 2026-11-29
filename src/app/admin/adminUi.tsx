// Shared look of the Admin console.
import type { ReactNode } from 'react'

export const card = 'rounded-2xl border border-gray-200 bg-white p-5 shadow-sm'
export const field = 'w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900'
export const labelCls = 'text-xs text-gray-500'
export const hintCls = 'text-[11px] text-gray-400'
export const primary = 'rounded-full bg-brand-600 px-4 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50'
export const heading = 'text-base font-medium text-gray-900'

export function Feedback({ error, success }: { error: string | null; success: string | null }) {
  return (
    <>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {success && <p className="text-sm text-green-600">{success}</p>}
    </>
  )
}

/** A long explanation tucked behind a small "How it works" toggle. */
export function InfoNote({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="text-[11px] text-gray-400">
      <summary className="cursor-pointer select-none list-none hover:text-gray-600">ⓘ {label}</summary>
      <div className="mt-1 max-w-prose space-y-1 text-xs text-gray-500">{children}</div>
    </details>
  )
}
