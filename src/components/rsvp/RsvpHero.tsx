'use client'

import { LANGS, LANG_NAME, type Lang } from '@/lib/rsvpText'
import type { CoverView } from '@/lib/coverFrame'
import { Rings } from '@/components/brand/Rings'
import CoverImage from './CoverImage'

/**
 * Top of the public RSVP page: the cover photo with the names over it, or a soft blush panel with the rings mark when
 * there is no cover. Shared by the answer form and the day-of view.
 */
export default function RsvpHero({
  coverUrl,
  coverView,
  coverMobileView,
  eyebrow,
  title,
  subtitle,
  lang,
  onLang,
  languageLabel,
}: {
  coverUrl: string | null
  coverView: CoverView
  coverMobileView: CoverView | null
  eyebrow: string
  title: string
  subtitle: string
  lang: Lang
  onLang: (l: Lang) => void
  languageLabel: string
}) {
  const langPicker = (
    <label className="absolute right-3 top-3 z-10 flex items-center rounded-full bg-white/85 px-2 py-1 text-xs text-gray-700 shadow-sm backdrop-blur">
      <span className="sr-only">{languageLabel}</span>
      <select value={lang} onChange={(e) => onLang(e.target.value as Lang)} className="bg-transparent text-xs text-gray-800 focus:outline-none" aria-label={languageLabel}>
        {LANGS.map((l) => <option key={l} value={l}>{LANG_NAME[l]}</option>)}
      </select>
    </label>
  )

  return coverUrl ? (
    <div className="relative h-80 w-full sm:h-[28rem] lg:h-[34rem]">
      <CoverImage url={coverUrl} view={coverView} mobileView={coverMobileView} />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/10" />
      {langPicker}
      <div className="absolute inset-x-0 bottom-0 space-y-2 px-6 pb-8 text-center text-white sm:px-10">
        <p className="text-xs uppercase tracking-[0.25em] text-white/85">{eyebrow}</p>
        <h1 className="text-5xl font-medium leading-tight sm:text-6xl">{title}</h1>
        {subtitle && <p className="text-sm text-white/90">{subtitle}</p>}
      </div>
    </div>
  ) : (
    <div className="relative bg-gradient-to-b from-brand-100/70 to-white px-6 pb-8 pt-16 text-center sm:px-10">
      {langPicker}
      <Rings className="mx-auto h-6 w-9 text-brand-500" />
      <p className="mt-4 text-xs uppercase tracking-[0.25em] text-brand-700">{eyebrow}</p>
      <h1 className="mt-2 text-5xl font-medium leading-tight text-gray-900 sm:text-6xl">{title}</h1>
      {subtitle && <p className="mt-2 text-sm text-gray-600">{subtitle}</p>}
    </div>
  )
}
