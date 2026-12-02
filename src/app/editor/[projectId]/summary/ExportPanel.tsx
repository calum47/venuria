'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import type { Locale } from '@/i18n/config'
import type { PdfExportData, PdfSections } from '@/lib/pdfExport/types'
import { safeFilePart } from '@/lib/pdfExport/text'
import { supabase } from '@/lib/supabase/client'

const SECTION_KEYS = ['cover', 'plans', 'tableViews', 'items', 'vips', 'guests'] as const satisfies readonly (keyof PdfSections)[]

export default function ExportPanel({ data }: { data: PdfExportData }) {
  const t = useTranslations('Export')
  const tp = useTranslations('Pdf')
  const tip = useTranslations('Tips')
  const locale = useLocale() as Locale
  const sectionText = {
    cover: { label: t('secCover'), hint: t('secCoverHint') },
    plans: { label: t('secPlans'), hint: t('secPlansHint') },
    tableViews: { label: t('secTableViews'), hint: t('secTableViewsHint') },
    items: { label: t('secItems'), hint: t('secItemsHint') },
    vips: { label: t('secVips'), hint: t('secVipsHint') },
    guests: { label: t('secGuests'), hint: t('secGuestsHint') },
  }
  const [sections, setSections] = useState<PdfSections>({ cover: true, plans: true, tableViews: true, items: true, vips: true, guests: true })
  const [roomIds, setRoomIds] = useState<string[]>(data.rooms.map((r) => r.id))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const needsRooms = sections.plans || sections.tableViews
  // The cover alone is not a document.
  const anySection = SECTION_KEYS.some((k) => k !== 'cover' && sections[k])
  const canExport = anySection && (!needsRooms || roomIds.length > 0 || sections.items || sections.vips || sections.guests) && !busy

  async function run() {
    setBusy(true)
    setError(null)
    try {
      // Loaded on demand so the PDF libraries never weigh on the editor pages.
      const [{ buildProjectPdf }, { loadFontData, loadLogo, loadBrandMark, loadGuestPhotos }] = await Promise.all([
        import('@/lib/pdfExport/build'),
        import('@/lib/pdfExport/assets'),
      ])
      // The team's look (Settings → Exports). A font or logo that cannot be loaded never blocks the export.
      const style = data.teamStyle
      const [fonts, logo, brandMark, guestPhotos] = await Promise.all([
        loadFontData(style.font),
        style.showLogo && data.logoPath ? loadLogo(supabase, data.logoPath) : Promise.resolve(null),
        loadBrandMark(),
        sections.vips ? loadGuestPhotos(supabase, data.guests) : Promise.resolve(null),
      ])
      const doc = buildProjectPdf(data, { sections, roomIds, style, fonts, logo, brandMark, guestPhotos, t: tp, locale })
      doc.save(`venuria-${safeFilePart(data.projectTitle)}-${data.eventDate ?? 'plan'}.pdf`)
    } catch (e) {
      console.error('PDF export failed', e)
      setError(t('failed'))
    } finally {
      setBusy(false)
    }
  }

  const pill = (on: boolean) =>
    `rounded-full border px-3 py-1 text-xs ${on ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`

  return (
    <section className="mb-6 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="flex items-center gap-2 text-base font-medium text-gray-900">{t('title')}<InfoTip text={tip('summaryExport')} /></h2>
        <div className="flex flex-wrap gap-1.5">
          {SECTION_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={sections[key]}
              title={sectionText[key].hint}
              onClick={() => setSections({ ...sections, [key]: !sections[key] })}
              className={pill(!!sections[key])}
            >
              {sections[key] && '✓ '}{sectionText[key].label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-3">
          {error && <span className="text-sm text-red-600">{error}</span>}
          <button
            type="button"
            onClick={run}
            disabled={!canExport}
            className="rounded-full bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-40"
          >
            {busy ? t('creating') : t('download')}
          </button>
        </div>
      </div>

      {needsRooms && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="text-xs text-gray-400">{t('rooms')}</span>
          {data.rooms.map((r) => {
            const on = roomIds.includes(r.id)
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={on}
                onClick={() => setRoomIds(on ? roomIds.filter((id) => id !== r.id) : [...roomIds, r.id])}
                className={pill(on)}
              >
                {on && '✓ '}{r.name}
              </button>
            )
          })}
          {roomIds.length === 0 && <span className="text-xs text-amber-700">{t('tickRoom')}</span>}
        </div>
      )}

      <details className="mt-2">
        <summary className="inline-block cursor-pointer select-none text-xs text-gray-400 hover:text-gray-600">ⓘ</summary>
        <p className="mt-1 text-xs text-gray-400">{t('note')}</p>
      </details>
    </section>
  )
}
