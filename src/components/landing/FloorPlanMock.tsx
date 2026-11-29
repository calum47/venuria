/** Decorative floor plan for the hero. Drawn in SVG, not a screenshot, so it stays sharp and light. */
const TABLES: [number, number][] = [
  [90, 110], [190, 110], [290, 110], [390, 110],
  [90, 210], [190, 210], [290, 210], [390, 210],
  [90, 310], [190, 310], [290, 310], [390, 310],
]

function Table({ x, y, seats = 8 }: { x: number; y: number; seats?: number }) {
  return (
    <g>
      {Array.from({ length: seats }, (_, i) => {
        const a = (i / seats) * Math.PI * 2
        return <circle key={i} cx={x + Math.cos(a) * 27} cy={y + Math.sin(a) * 27} r={5} className="fill-brand-200 stroke-brand-400" strokeWidth={1} />
      })}
      <circle cx={x} cy={y} r={19} className="fill-white stroke-brand-500" strokeWidth={1.5} />
    </g>
  )
}

export function FloorPlanMock({ title, seated, tables }: { title: string; seated: string; tables: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-lg">
      <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-gray-300" />
        </div>
        <p className="text-xs font-medium text-gray-600">{title}</p>
        <span className="w-10" />
      </div>
      <svg viewBox="0 0 480 400" role="img" aria-label={title} className="block w-full bg-gray-50">
        <defs>
          <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" className="stroke-gray-200" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="480" height="400" fill="url(#grid)" />
        <rect x="20" y="20" width="440" height="360" rx="8" className="fill-none stroke-gray-400" strokeWidth="2" />
        <rect x="150" y="26" width="180" height="26" rx="4" className="fill-brand-100 stroke-brand-400" strokeWidth="1.2" />
        <rect x="26" y="150" width="34" height="100" rx="4" className="fill-brand-50 stroke-brand-300" strokeDasharray="4 3" strokeWidth="1.2" />
        {TABLES.map(([x, y], i) => (
          <Table key={i} x={x + 10} y={y + 14} />
        ))}
      </svg>
      <div className="flex gap-4 border-t border-gray-200 px-4 py-2.5 text-xs text-gray-600">
        <span>{tables}</span>
        <span>{seated}</span>
      </div>
    </div>
  )
}
