import Link from 'next/link'
import type { AttentionItem } from '@/lib/plannerOverview'
import MarkPaidButton from './MarkPaidButton'

const DOT = { red: 'bg-red-500', amber: 'bg-amber-500', info: 'bg-brand-400' } as const

/** The few things worth opening first; an overdue payment can be marked paid right here. Renders nothing visible but the "all clear" line when there is nothing to do. */
export default function NeedsAttention({ title, items, total, empty, footer, tip }: { title: string; items: AttentionItem[]; total?: number; empty: string; footer?: { href: string; label: string }; tip?: React.ReactNode }) {
  const count = total ?? items.length
  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <h2 className="flex items-center gap-2 border-b border-gray-100 px-4 py-3 font-serif text-lg text-gray-900">
        <span>{title}</span>
        {count > 0 && <span className="rounded-md bg-gray-100 px-1.5 py-px font-sans text-xs font-medium tabular-nums text-gray-600">{count}</span>}
        {tip}
      </h2>
      <div>
        {items.length === 0 ? (
          <p className="px-4 py-4 text-sm text-gray-400">{empty}</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {items.map((i) => (
              <li key={i.key} className="relative">
                <Link href={i.href} className="flex items-start gap-3 px-4 py-2.5 text-sm hover:bg-gray-50">
                  <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[i.tone]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-gray-900">{i.text}</span>
                    {i.sub && <span className="block truncate text-xs text-gray-400">{i.sub}</span>}
                  </span>
                  {i.amount && <span className={`shrink-0 tabular-nums ${i.tone === 'red' ? 'text-red-700' : 'text-gray-700'}`}>{i.amount}</span>}
                </Link>
                {i.paymentId && (
                  <div className="-mt-1.5 flex justify-end px-4 pb-2.5">
                    <MarkPaidButton paymentId={i.paymentId} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {footer && <Link href={footer.href} className="block border-t border-gray-100 px-4 py-2.5 text-xs text-brand-700 hover:bg-gray-50">{footer.label}</Link>}
      </div>
    </section>
  )
}
