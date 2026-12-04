import Link from 'next/link'

/** A titled block that folds (Venue Areas on the Overview). `open` = start unfolded. */
export function HubSection({
  title,
  helper,
  status,
  statusClass = 'text-gray-400',
  dataTour,
  open = false,
  children,
}: {
  title: string
  helper?: string
  status?: string
  statusClass?: string
  dataTour?: string
  open?: boolean
  children: React.ReactNode
}) {
  return (
    <details data-tour={dataTour} open={open} className="group border-b border-gray-100 last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3.5 hover:bg-gray-50 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-lg font-semibold text-gray-900">{title}</span>
          {helper && <span className="block text-xs text-gray-500">{helper}</span>}
        </span>
        {status && <span className={`shrink-0 text-xs ${statusClass}`}>{status}</span>}
        <span aria-hidden className="shrink-0 text-gray-400 transition-transform group-open:rotate-180">⌄</span>
      </summary>
      <div className="border-t border-gray-100 bg-gray-50/40 px-5 py-4">{children}</div>
    </details>
  )
}

export { Link }
