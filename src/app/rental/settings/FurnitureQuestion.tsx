'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { saveVendorFurniture } from './actions'

/** "Furniture to rent?" Yes adds the Furniture page; No hides it (the counts are kept). */
export default function FurnitureQuestion({ initial }: { initial: boolean }) {
  const t = useTranslations('VendorSettings')
  const router = useRouter()
  const [value, setValue] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const choose = (next: boolean) => {
    if (next === value) return
    const prev = value
    setValue(next)
    setError(null)
    startTransition(async () => {
      const res = await saveVendorFurniture(next)
      if (res.error) {
        setValue(prev)
        setError(res.error)
      } else router.refresh()
    })
  }

  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div>
        <h2 className="font-serif text-lg font-semibold text-gray-900">{t('furnitureQuestion')}</h2>
        <p className="text-xs text-gray-500">{t('furnitureQuestionHelp')}</p>
      </div>
      <div className="flex rounded-full border border-gray-200 p-0.5">
        {[true, false].map((v) => (
          <button
            key={String(v)}
            type="button"
            aria-pressed={value === v}
            disabled={pending}
            onClick={() => choose(v)}
            className={`rounded-full px-3 py-1 text-sm ${value === v ? 'bg-brand-50 font-medium text-brand-800' : 'text-gray-500 hover:text-gray-800'}`}
          >
            {v ? t('yes') : t('no')}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="w-full text-sm text-red-600">{error}</p>}
    </section>
  )
}
