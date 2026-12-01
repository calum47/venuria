/** Small line icons shared by the planner pages. */

export function FileIcon({ className = 'h-3.5 w-3.5 shrink-0 text-brand-500' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
    </svg>
  )
}

export function EyeIcon({ open, className }: { open: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="M3 3l18 18" />}
    </svg>
  )
}

/** "Couple sees it": a coloured eye when shown, a crossed grey eye when not; click to change. */
export function EyeToggle({ on, disabled, onClick, labelOn, labelOff }: { on: boolean; disabled?: boolean; onClick: () => void; labelOn: string; labelOff: string }) {
  return (
    <button type="button" aria-pressed={on} disabled={disabled} onClick={onClick} title={on ? labelOn : labelOff} aria-label={on ? labelOn : labelOff} className={`shrink-0 rounded-md p-1 ${on ? 'text-brand-600 hover:bg-brand-50' : 'text-gray-300 hover:bg-gray-100 hover:text-gray-600'} disabled:opacity-50`}>
      <EyeIcon open={on} className="h-4 w-4" />
    </button>
  )
}
