/** Decorative floor plan for the hero. Drawn in SVG, not a screenshot, so it stays sharp and light. */
const TABLES: [number, number][] = [
  [75, 105], [155, 105], [235, 105], [315, 105], [395, 105],
  [75, 200], [155, 200], [235, 200], [315, 200], [395, 200],
]
// Outline of the room: an L shape, with a service block cut out of the bottom-right corner.
const ROOM = 'M20 20 H460 V272 H388 V380 H20 Z'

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

function Plant({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={10} className="fill-[#e3ebdc] stroke-[#8fa884]" strokeWidth={1.2} />
      <circle cx={x} cy={y} r={4} className="fill-[#b5c8a8]" />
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
      <svg viewBox="0 0 480 400" role="img" aria-label={title} className="block w-full bg-gray-100">
        <defs>
          <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" className="stroke-gray-200" strokeWidth="0.6" />
          </pattern>
          <pattern id="dance" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0V12" className="stroke-brand-300" strokeWidth="2" />
          </pattern>
        </defs>

        {/* Room: white floor with a grid, thick walls, a cut-out service block at bottom right */}
        <path d={ROOM} className="fill-white" />
        <path d={ROOM} fill="url(#grid)" />
        <path d={ROOM} className="fill-none stroke-gray-500" strokeWidth={3} strokeLinejoin="round" />
        <rect x="392" y="276" width="64" height="100" className="fill-gray-200" />
        <path d="M388 272V380" className="stroke-gray-500" strokeWidth={3} />

        {/* Windows along the top wall */}
        {[70, 190, 330, 410].map((x) => (
          <rect key={x} x={x - 20} y="17" width="40" height="6" rx="1" className="fill-sky-100 stroke-sky-400" strokeWidth={1} />
        ))}

        {/* Entrance door with its swing, on the bottom wall */}
        <path d="M90 380H126" className="stroke-white" strokeWidth={5} />
        <path d="M90 380A36 36 0 0 1 126 344" className="fill-none stroke-gray-400" strokeDasharray="3 3" strokeWidth={1.2} />
        <path d="M126 380V344" className="stroke-gray-500" strokeWidth={1.5} />

        {/* Sweetheart table */}
        <rect x="190" y="30" width="100" height="22" rx="4" className="fill-brand-100 stroke-brand-400" strokeWidth={1.2} />

        {/* Dance floor zone and DJ booth */}
        <rect x="150" y="262" width="190" height="96" rx="6" fill="url(#dance)" className="stroke-brand-400" strokeDasharray="5 3" strokeWidth={1.2} />
        <rect x="205" y="350" width="80" height="20" rx="3" className="fill-brand-200 stroke-brand-500" strokeWidth={1.2} />

        {/* Bar along the left wall, with stools */}
        <rect x="24" y="262" width="22" height="110" rx="3" className="fill-gray-300 stroke-gray-500" strokeWidth={1.2} />
        {[282, 306, 330, 354].map((y) => (
          <circle key={y} cx="58" cy={y} r="5" className="fill-white stroke-gray-500" strokeWidth={1.2} />
        ))}

        {/* Tables */}
        {TABLES.map(([x, y], i) => (
          <Table key={i} x={x + 10} y={y + 14} />
        ))}

        {/* Obstacles: structural columns (solid, with a cross) */}
        {[[125, 154], [285, 154], [445, 154]].map(([x, y]) => (
          <g key={x}>
            <rect x={x - 8} y={y - 8} width="16" height="16" className="fill-gray-400 stroke-gray-600" strokeWidth={1.2} />
            <path d={`M${x - 8} ${y - 8}L${x + 8} ${y + 8}M${x + 8} ${y - 8}L${x - 8} ${y + 8}`} className="stroke-gray-600" strokeWidth={0.8} />
          </g>
        ))}

        {/* Plants */}
        <Plant x={38} y={38} />
        <Plant x={442} y={38} />
        <Plant x={360} y={365} />
      </svg>
      <div className="flex gap-4 border-t border-gray-200 px-4 py-2.5 text-xs text-gray-600">
        <span>{tables}</span>
        <span>{seated}</span>
      </div>
    </div>
  )
}
