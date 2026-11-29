import type { ReactNode } from 'react'

/** Illustrated product mockups for the landing page. Hand-built, not screenshots; names and figures are invented. */
function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="img" aria-label={label} className="overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-lg">
      <div className="flex items-center gap-1.5 border-b border-gray-200 bg-gray-50 px-4 py-2.5" aria-hidden="true">
        <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
      </div>
      <div aria-hidden="true" className="p-5">{children}</div>
    </div>
  )
}

const NAMES = ['JM', 'FK', 'AL', 'PR', 'SO', 'DT', 'MB', 'CE']

export function SeatingMockup({ label }: { label: string }) {
  return (
    <Frame label={label}>
      <svg viewBox="0 0 320 220" className="w-full">
        {[[80, 110, 3], [240, 110, 5]].map(([cx, cy, vip]) => (
          <g key={cx}>
            <circle cx={cx} cy={cy} r={36} className="fill-white stroke-brand-500" strokeWidth={1.5} />
            {NAMES.map((n, i) => {
              const a = (i / 8) * Math.PI * 2 - Math.PI / 2
              const x = cx + Math.cos(a) * 56
              const y = cy + Math.sin(a) * 56
              const filled = i < (vip as number) + 2
              return (
                <g key={n}>
                  <circle cx={x} cy={y} r={14} className={filled ? 'fill-brand-100 stroke-brand-400' : 'fill-gray-50 stroke-gray-300'} strokeWidth={1} />
                  {filled && <text x={x} y={y + 3.5} textAnchor="middle" className="fill-brand-800" style={{ fontSize: 9, fontWeight: 600 }}>{n}</text>}
                </g>
              )
            })}
          </g>
        ))}
      </svg>
    </Frame>
  )
}

export function RsvpMockup({ label, yes, no, diet, names }: { label: string; yes: string; no: string; diet: string; names: string }) {
  return (
    <Frame label={label}>
      <div className="mx-auto max-w-xs space-y-4 text-center">
        <p className="font-serif text-3xl font-semibold text-gray-900">{names}</p>
        <p className="text-xs uppercase tracking-widest text-brand-600">14.06.2027</p>
        <div className="grid grid-cols-2 gap-2">
          <span className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white">{yes}</span>
          <span className="rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700">{no}</span>
        </div>
        <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-left text-xs text-gray-500">{diet}</div>
      </div>
    </Frame>
  )
}

export function PaymentsMockup({ label, paid, due }: { label: string; paid: string; due: string }) {
  const rows: [string, string, boolean][] = [
    ['Casa Flora', '€1,200', true],
    ['Catering Sol', '€4,800', true],
    ['DJ Marea', '€900', false],
    ['Rentals Norte', '€650', false],
  ]
  return (
    <Frame label={label}>
      <ul className="divide-y divide-gray-200 text-sm">
        {rows.map(([name, amount, isPaid]) => (
          <li key={name} className="flex items-center justify-between py-3">
            <span className="font-medium text-gray-800">{name}</span>
            <span className="flex items-center gap-3">
              <span className="text-gray-600">{amount}</span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${isPaid ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>{isPaid ? paid : due}</span>
            </span>
          </li>
        ))}
      </ul>
    </Frame>
  )
}

export function TimetableMockup({ label, items }: { label: string; items: [string, string][] }) {
  return (
    <Frame label={label}>
      <ol className="space-y-3">
        {items.map(([time, title]) => (
          <li key={time} className="flex items-center gap-4">
            <span className="w-12 text-sm font-medium tabular-nums text-brand-700">{time}</span>
            <span className="flex-1 rounded-lg border-l-4 border-brand-400 bg-brand-50 px-3 py-2 text-sm text-gray-800">{title}</span>
          </li>
        ))}
      </ol>
    </Frame>
  )
}
