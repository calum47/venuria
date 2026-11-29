'use client'

import { useState, type ReactNode } from 'react'

/** Tabs for the Admin console. Every panel stays mounted (just hidden), so half-filled forms survive a tab switch. */
export default function AdminTabs({ tabs }: { tabs: { key: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]?.key)
  return (
    <div className="space-y-5">
      <div className="flex gap-1 border-b border-gray-200" role="tablist">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active === t.key}
            onClick={() => setActive(t.key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${active === t.key ? 'border-brand-600 font-medium text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.key} role="tabpanel" hidden={active !== t.key} className="space-y-5">
          {t.content}
        </div>
      ))}
    </div>
  )
}
