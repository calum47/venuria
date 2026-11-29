import type { CSSProperties, ReactNode } from 'react'
import Image from 'next/image'

/** Illustrated product mockups for the landing page. Hand-built, not screenshots; names and figures are invented. */
function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="img" aria-label={label} className="overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-lg">
      <div className="flex items-center gap-1.5 border-b border-gray-200 bg-gray-50 px-4 py-2.5" aria-hidden="true">
        <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
      </div>
      <div aria-hidden="true">{children}</div>
    </div>
  )
}

function Cursor({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} aria-hidden="true">
      <path d="M5 3l14 8-6 1.8L9.8 19z" fill="#221e1c" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}

const SEATS = ['JM', 'FK', 'AL', 'PR', 'SO', 'DT', 'MB', 'CE']

type SeatingProps = { label: string; seatTitle: string; noGuest: string; search: string; names: string[]; addNew: string; guestName: string; add: string }

export function SeatingMockup({ label, seatTitle, noGuest, search, names, addNew, guestName, add }: SeatingProps) {
  return (
    <Frame label={label}>
      <div className="relative bg-gray-50 p-3">
        <svg viewBox="0 0 320 220" className="w-full">
          {[[80, 110], [240, 110]].map(([cx, cy], t) => (
            <g key={cx}>
              <circle cx={cx} cy={cy} r={36} className="fill-white stroke-brand-500" strokeWidth={1.5} />
              {SEATS.map((n, i) => {
                const a = (i / 8) * Math.PI * 2 - Math.PI / 2
                const x = cx + Math.cos(a) * 56
                const y = cy + Math.sin(a) * 56
                const selected = t === 0 && i === 6
                const filled = t === 0 ? i < 3 || i === 7 : i < 7
                return (
                  <g key={n}>
                    <circle
                      cx={x} cy={y} r={14}
                      className={selected ? 'fill-brand-500 stroke-brand-700' : filled ? 'fill-brand-100 stroke-brand-400' : 'fill-gray-50 stroke-gray-300'}
                      strokeWidth={selected ? 2 : 1}
                    />
                    {filled && <text x={x} y={y + 3.5} textAnchor="middle" className="fill-brand-800" style={{ fontSize: 9, fontWeight: 600 }}>{n}</text>}
                  </g>
                )
              })}
            </g>
          ))}
        </svg>
        {/* Pointer on the chair that was just clicked */}
        <Cursor className="absolute h-8 w-8 drop-shadow-md" style={{ left: '6.5%', top: '48%' }} />
        {/* Seat popover, like the one in the editor; it covers part of the first table */}
        <div className="absolute left-[19%] top-[6%] w-[33%] min-w-[150px] rounded-xl border border-gray-200 bg-white p-3 text-[11px] shadow-lg">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-gray-900">{seatTitle}</p>
            <span className="text-gray-400">✕</span>
          </div>
          <p className="mt-0.5 text-gray-500">{noGuest}</p>
          <div className="mt-2 rounded-lg border border-gray-200 px-2 py-1.5 text-gray-400">{search}</div>
          <ul className="mt-2 divide-y divide-gray-100">
            {names.map((n) => (
              <li key={n} className="py-1.5 text-gray-800">{n}</li>
            ))}
          </ul>
          <p className="mt-2 border-t border-gray-200 pt-2 text-[9px] font-medium uppercase tracking-wide text-gray-400">{addNew}</p>
          <div className="mt-1.5 flex gap-1.5">
            <span className="flex-1 rounded-lg border border-gray-200 px-2 py-1.5 text-gray-400">{guestName}</span>
            <span className="rounded-lg bg-brand-200 px-2.5 py-1.5 font-medium text-white">{add}</span>
          </div>
        </div>
      </div>
    </Frame>
  )
}

export function RsvpMockup(p: {
  label: string; invited: string; names: string; venueDate: string; yes: string; no: string
  programme: string; days: [string, string][]; hotels: string; hotelList: [string, string][]; map: string
}) {
  return (
    <Frame label={p.label}>
      <div className="relative h-64 w-full">
        <Image src="/landing/rsvp-hero.jpg" alt="" fill sizes="(min-width: 768px) 560px, 100vw" className="object-cover object-[30%_20%]" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent" />
        <div className="absolute inset-x-0 bottom-3 text-center text-white">
          <p className="text-[10px] uppercase tracking-[0.2em]">{p.invited}</p>
          <p className="font-serif text-3xl font-semibold leading-tight">{p.names}</p>
          <p className="text-[11px]">{p.venueDate}</p>
        </div>
      </div>
      <div className="space-y-4 p-5">
        <div className="grid grid-cols-2 gap-2 text-center">
          <span className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium text-white">{p.yes}</span>
          <span className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs text-gray-700">{p.no}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="mb-2 text-xs font-semibold text-gray-800">{p.programme}</p>
            <ul className="space-y-1.5 text-xs text-gray-600">
              {p.days.map(([d, t]) => (
                <li key={d}><span className="font-medium text-brand-700">{d}</span> · {t}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-gray-200 p-3">
            <p className="mb-2 text-xs font-semibold text-gray-800">{p.hotels}</p>
            <ul className="space-y-1.5 text-xs text-gray-600">
              {p.hotelList.map(([h, d]) => (
                <li key={h} className="flex justify-between gap-2"><span>{h}</span><span className="text-gray-400">{d}</span></li>
              ))}
            </ul>
            <p className="mt-2 inline-block rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-medium text-brand-700">{p.map}</p>
          </div>
        </div>
      </div>
    </Frame>
  )
}

export function PaymentsMockup({ label, rows }: { label: string; rows: { vendor: string; kind: string; amount: string; status: string; paid: boolean }[] }) {
  return (
    <Frame label={label}>
      <ul className="divide-y divide-gray-200 p-5 text-sm">
        {rows.map((r) => (
          <li key={r.vendor} className="flex items-center justify-between gap-3 py-3">
            <span>
              <span className="block font-medium text-gray-800">{r.vendor}</span>
              <span className="block text-xs text-gray-500">{r.kind}</span>
            </span>
            <span className="flex items-center gap-3">
              <span className="text-gray-600">{r.amount}</span>
              <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${r.paid ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>{r.status}</span>
            </span>
          </li>
        ))}
      </ul>
    </Frame>
  )
}

export function TimetableMockup({ label, items }: { label: string; items: { time: string; title: string; vendor?: string }[] }) {
  return (
    <Frame label={label}>
      <ol className="space-y-3 p-5">
        {items.map((it) => (
          <li key={it.time} className="flex items-center gap-4">
            <span className="w-12 text-sm font-medium tabular-nums text-brand-700">{it.time}</span>
            <span className="flex flex-1 items-center justify-between gap-2 rounded-lg border-l-4 border-brand-400 bg-brand-50 px-3 py-2 text-sm text-gray-800">
              {it.title}
              {it.vendor && <span className="rounded-full bg-white px-2 py-0.5 text-xs text-brand-700 shadow-sm">{it.vendor}</span>}
            </span>
          </li>
        ))}
      </ol>
    </Frame>
  )
}
