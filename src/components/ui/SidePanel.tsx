'use client'

import { useEffect } from 'react'

/**
 * A panel that slides in from the right (full screen on phones). Esc or the backdrop closes it, unless `locked`
 * (e.g. something is being saved). The page behind stays where it was.
 */
export default function SidePanel({ title, onClose, closeLabel, locked = false, wide = false, footer, children }: { title: string; onClose: () => void; closeLabel: string; locked?: boolean; wide?: boolean; /** Stays at the bottom while the content scrolls (Save / Cancel / Delete). */ footer?: React.ReactNode; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !locked) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, locked])
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={closeLabel} onClick={() => !locked && onClose()} className="absolute inset-0 cursor-default bg-gray-900/20" />
      <aside className={`absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-xl motion-safe:animate-[slideIn_.18s_ease-out] sm:rounded-l-2xl ${wide ? 'max-w-2xl' : 'max-w-lg'}`}>
        <header className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
          <h2 className="text-xl text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} disabled={locked} aria-label={closeLabel} className="rounded-lg px-2 py-1 text-xl leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-40">×</button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="border-t border-gray-100 bg-white px-5 py-3">{footer}</footer>}
      </aside>
    </div>
  )
}
