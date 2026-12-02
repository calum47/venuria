/** One number on top of My projects. The ⓘ explains what is counted (shows on hover, keyboard focus or tap). */
export default function StatTile({
  label,
  value,
  sub,
  subTone = 'text-gray-500',
  info,
}: {
  label: string
  value: React.ReactNode
  sub?: React.ReactNode
  subTone?: string
  info: string
}) {
  return (
    <div className="group relative rounded-2xl border border-gray-200 bg-white px-4 py-3.5 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs text-gray-500">{label}</p>
        <button type="button" aria-label={info} className="peer -mr-1 -mt-1 flex h-6 w-6 items-center justify-center rounded-full text-[11px] text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus:bg-gray-100 focus:outline-none">ⓘ</button>
        <span role="tooltip" className="pointer-events-none absolute right-2 top-9 z-20 hidden w-64 rounded-xl border border-gray-200 bg-white p-3 text-xs leading-snug text-gray-600 shadow-lg peer-hover:block peer-focus:block">{info}</span>
      </div>
      <p className="mt-0.5 font-serif text-3xl font-semibold leading-tight text-gray-900">{value}</p>
      {sub && <p className={`mt-0.5 text-xs ${subTone}`}>{sub}</p>}
    </div>
  )
}
