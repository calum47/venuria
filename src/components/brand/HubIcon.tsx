/** Small outline icons for project sections (24px grid, drawn for Venuria). Each one should say its section without the label: the sidebar folds to icons only. */
export type HubIconName = 'editor' | 'summary' | 'payments' | 'timetable' | 'rundown' | 'guests' | 'documents' | 'live' | 'budget' | 'tasks' | 'inspo' | 'overview' | 'rsvp' | 'vendors' | 'settings' | 'money'

const PATHS: Record<HubIconName, React.ReactNode> = {
  // Overview: a house.
  overview: (
    <>
      <path d="M3.5 11 12 4l8.5 7" />
      <path d="M5.5 9.5V20h13V9.5" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  // Floor plan: a round table with four chairs, seen from above.
  editor: (
    <>
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="3.8" r="1.6" />
      <circle cx="12" cy="20.2" r="1.6" />
      <circle cx="3.8" cy="12" r="1.6" />
      <circle cx="20.2" cy="12" r="1.6" />
    </>
  ),
  // Furniture & sourcing: a chair.
  summary: (
    <>
      <path d="M7 3.5h10v8H7z" />
      <path d="M5.5 11.5h13v3h-13z" />
      <path d="M7 14.5V21M17 14.5V21" />
    </>
  ),
  // Guests: two people.
  guests: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c.5-3.6 3-5.8 6-5.8s5.5 2.2 6 5.8" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M16 14.3c2.8-.3 4.6 1.6 5 4.7" />
    </>
  ),
  // RSVP page: an envelope with a heart.
  rsvp: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M3 6.5l9 6.5 9-6.5" />
      <path d="M12 17.2s-2.6-1.5-2.6-3.2a1.4 1.4 0 0 1 2.6-.8 1.4 1.4 0 0 1 2.6.8c0 1.7-2.6 3.2-2.6 3.2z" />
    </>
  ),
  // Timetable: a clock.
  timetable: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.2 2" />
    </>
  ),
  rundown: (
    <>
      <path d="M9 6h12M9 12h12M9 18h12" />
      <path d="M4 6h.01M4 12h.01M4 18h.01" />
    </>
  ),
  live: (
    <>
      <circle cx="12" cy="12" r="2.5" />
      <path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14" />
    </>
  ),
  // Vendors: a shop front with an awning.
  vendors: (
    <>
      <path d="M3.5 9 5 4h14l1.5 5" />
      <path d="M3.5 9a2.8 2.8 0 0 0 5.7 0 2.8 2.8 0 0 0 5.6 0 2.8 2.8 0 0 0 5.7 0" />
      <path d="M5 11.5V20h14v-8.5" />
      <path d="M10 20v-4.5h4V20" />
    </>
  ),
  // Money: a wallet.
  money: (
    <>
      <path d="M4 7.5h14.5a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5.5A2 2 0 0 1 3.5 18V6a2 2 0 0 1 2-2H16" />
      <path d="M20.5 11.5H16a2 2 0 0 0 0 4h4.5" />
      <path d="M16.5 13.5h.01" />
    </>
  ),
  payments: (
    <>
      <rect x="2.5" y="5" width="19" height="14" rx="3" />
      <path d="M2.5 10h19M6.5 15h4" />
    </>
  ),
  budget: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v9l6.4 6.4" />
    </>
  ),
  documents: (
    <>
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h6" />
    </>
  ),
  // Tasks: a checklist.
  tasks: (
    <>
      <path d="M4 6.5l1.5 1.5L8.5 5M4 12.5l1.5 1.5 3-3M4 18.5l1.5 1.5 3-3" />
      <path d="M11.5 6.5H20M11.5 12.5H20M11.5 18.5H20" />
    </>
  ),
  // Inspo: sparkles.
  inspo: (
    <>
      <path d="M10 3.5l1.7 4.8 4.8 1.7-4.8 1.7L10 16.5l-1.7-4.8L3.5 10l4.8-1.7z" />
      <path d="M18 14l.9 2.1 2.1.9-2.1.9L18 20l-.9-2.1L15 17l2.1-.9z" />
    </>
  ),
  // Project settings: sliders.
  settings: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </>
  ),
}

export function HubIcon({ name, className = 'h-5 w-5' }: { name: HubIconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {PATHS[name]}
    </svg>
  )
}
