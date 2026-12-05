/** Small outline icons for the editor toolbar (16px, stroke = currentColor), same style as the hub icons. */
export type ToolIconName = 'summary' | 'arrange' | 'export' | 'seating' | 'zones' | 'indoor' | 'outdoor' | 'undo' | 'redo' | 'ceremony'

const PATHS: Record<ToolIconName, React.ReactNode> = {
  undo: (
    <>
      <path d="M9 7L4 12l5 5" />
      <path d="M4 12h11a5 5 0 010 10h-3" />
    </>
  ),
  redo: (
    <>
      <path d="M15 7l5 5-5 5" />
      <path d="M20 12H9a5 5 0 000 10h3" />
    </>
  ),
  ceremony: (
    <>
      <path d="M4 14a8 8 0 0116 0" />
      <path d="M7 19a5 5 0 0110 0" />
      <circle cx="12" cy="5" r="1.5" />
    </>
  ),
  summary: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2" />
      <path d="M9 9h6M9 13h6M9 17h3" />
    </>
  ),
  arrange: (
    <>
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
      <path d="M6.5 6.5l2 2M15.5 15.5l2 2M17.5 6.5l-2 2M8.5 15.5l-2 2" />
    </>
  ),
  export: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="M21 16l-5-5-8 9" />
    </>
  ),
  seating: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M16 5.2a3 3 0 010 5.6M18 14.4c1.9.8 3 2.7 3 5.6" />
    </>
  ),
  zones: (
    <>
      <path d="M4 7l8-4 8 4-8 4z" />
      <path d="M4 12l8 4 8-4M4 17l8 4 8-4" />
    </>
  ),
  indoor: (
    <>
      <path d="M4 21V9l8-5 8 5v12" />
      <path d="M9 21v-6h6v6" />
    </>
  ),
  outdoor: (
    <>
      <path d="M12 3c4 3 6 6 6 9a6 6 0 01-12 0c0-3 2-6 6-9z" />
      <path d="M12 21v-9" />
    </>
  ),
}

export default function ToolIcon({ name }: { name: ToolIconName }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-shrink-0">
      {PATHS[name]}
    </svg>
  )
}
