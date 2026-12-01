import type { ReactNode } from 'react'

/** Shared look of the planner's and the vendor's notification bell. */
export const bellItemCls = 'block rounded-xl px-3 py-2 text-sm transition-colors hover:bg-gray-50'

export function BellButton({ count, label, expanded, onClick }: { count: number; label: string; expanded: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={expanded}
      className={`relative rounded-full p-2 text-gray-600 transition-colors hover:bg-gray-100 ${expanded ? 'bg-gray-100' : ''}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 h-4 min-w-[16px] rounded-full bg-red-600 px-1 text-center text-[10px] leading-4 text-white">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </button>
  )
}

/** The dropdown: rounded card, a title row, the sections, and the "how it works" text folded away. */
export function BellPanel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="absolute right-0 z-50 mt-2 max-h-[70vh] w-[min(21rem,calc(100vw-2rem))] 3xl:w-[24rem] overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-lg">
      <p className="px-4 pb-1 pt-3 text-sm font-medium text-gray-900">{title}</p>
      {children}
      {hint && (
        <details className="border-t border-gray-100 px-4 py-2 text-[11px] text-gray-400">
          <summary className="cursor-pointer select-none hover:text-gray-600">ⓘ</summary>
          <p className="mt-1 leading-relaxed">{hint}</p>
        </details>
      )}
    </div>
  )
}

export function BellSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="px-1.5 pb-1.5">
      <h3 className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-gray-400">{title}</h3>
      <ul>{children}</ul>
    </section>
  )
}

export function BellEmpty({ children }: { children: ReactNode }) {
  return <p className="px-4 pb-6 pt-3 text-center text-sm text-gray-500">{children}</p>
}
