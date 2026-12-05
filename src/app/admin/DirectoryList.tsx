import type { ReactNode } from 'react'

export type DirectoryRow = { id: string; primary: string; secondary?: string | null; side: string; mono?: boolean; control?: ReactNode }

/** A list of who or what exists, with one detail and optional controls on the right. */
export function DirectoryList({ title, empty, rows }: { title: string; empty: string; rows: DirectoryRow[] }) {
  return (
    <section>
      <h2 className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">{title}</h2>
      <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="truncate text-gray-900">{r.primary}</p>
              {r.secondary && <p className="truncate text-xs text-gray-400">{r.secondary}</p>}
            </div>
            <span className="flex shrink-0 items-center gap-3">
              <span className={`text-xs text-gray-400 ${r.mono ? 'font-mono' : ''}`}>{r.side}</span>
              {r.control}
            </span>
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-2.5 text-sm text-gray-400">{empty}</li>}
      </ul>
    </section>
  )
}

/** Page title used by every admin screen. */
export function AdminTitle({ children }: { children: ReactNode }) {
  return <h1 className="font-serif text-3xl font-semibold text-gray-900">{children}</h1>
}
