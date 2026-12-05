'use client'

import { useTranslations } from 'next-intl'
import { useLayoutStore } from '@/stores/layoutStore'
import { categoryLabel } from '@/lib/categories'
import { DbCatalogItem } from '@/types/db'

// ─── Category display config ──────────────────────────────────────────────────

const CATEGORY_ORDER = ['tables', 'chairs', 'decorations']

const CATEGORY_ICONS: Record<string, string> = {
  tables:      '🪵',
  chairs:      '💺',
  decorations: '🌸',
}

// ─── Component ────────────────────────────────────────────────────────────────

type Props = {
  catalogItems: DbCatalogItem[]
  /** Click (or Enter) on an item: add it in the middle of the view. Dragging onto the plan still works. */
  onPick?: (item: DbCatalogItem) => void
}

export default function CatalogSidebar({ catalogItems, onPick }: Props) {
  const t = useTranslations('CatalogSidebar')
  const tcat = useTranslations('Categories')
  const { snapToGrid, toggleSnapToGrid, gridSizeCm, setGridSize } = useLayoutStore()

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, item: DbCatalogItem) => {
    e.dataTransfer.setData('catalogItem', JSON.stringify(item))
  }

  // Group items by category
  const grouped = catalogItems.reduce<Record<string, DbCatalogItem[]>>((acc, item) => {
    if (!acc[item.category]) acc[item.category] = []
    acc[item.category].push(item)
    return acc
  }, {})

  // Render in defined order, then alphabetically for any unknown categories
  const sortedCategories = Object.keys(grouped).sort((a, b) => {
    const ai = CATEGORY_ORDER.indexOf(a)
    const bi = CATEGORY_ORDER.indexOf(b)
    if (ai === -1 && bi === -1) return a.localeCompare(b)
    if (ai === -1) return 1
    if (bi === -1) return -1
    return ai - bi
  })

  return (
    <div className="w-64 3xl:w-72 h-full bg-white border-r border-gray-200 flex flex-col">

      {/* Header */}
      <div className="px-4 py-3 border-b border-gray-200 flex items-baseline justify-between">
        <h2 className="font-semibold text-gray-800 text-sm uppercase tracking-wide">
          {t('title')}
        </h2>
        <p className="text-xs text-gray-400">
          {t('items', { count: catalogItems.length })}
        </p>
      </div>

      {/* Items grouped by category (each group can be folded away) */}
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {sortedCategories.map((category) => (
          <details key={category} open className="group mb-1">
            <summary className="flex items-center gap-2 px-1 py-1.5 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
              <span className="text-[9px] text-gray-400 transition-transform group-open:rotate-90">▶</span>
              <p className="text-xs text-gray-400 uppercase tracking-wide font-medium">
                {categoryLabel(tcat, category)}
              </p>
              <span className="text-xs text-gray-300 ml-auto">
                {grouped[category].length}
              </span>
            </summary>

            <div className="space-y-1 pb-2">
              {grouped[category].map((item) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => handleDragStart(e, item)}
                  role="button"
                  tabIndex={0}
                  onClick={() => onPick?.(item)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick?.(item) } }}
                  title={t('itemHint', { name: item.name, w: item.width_cm, d: item.depth_cm })}
                  className="flex items-center gap-2 px-2 py-1.5 border border-gray-200 rounded-lg cursor-pointer active:cursor-grabbing
                             hover:border-blue-400 hover:bg-blue-50 transition-colors select-none"
                >
                  {/* Category colour chip */}
                  <div className={`w-6 h-6 rounded-md flex items-center justify-center text-xs flex-shrink-0 ${
                    category === 'tables'      ? 'bg-blue-50'   :
                    category === 'chairs'      ? 'bg-green-50'  :
                    category === 'decorations' ? 'bg-amber-50'  : 'bg-gray-100'
                  }`}>
                    {CATEGORY_ICONS[category] ?? '📦'}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-gray-800 truncate leading-tight">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-gray-400 leading-tight">
                      {item.width_cm} × {item.depth_cm} cm
                      {item.owner_type === 'rental' && <span className="ml-1.5 text-amber-500">{t('rental')}</span>}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </details>
        ))}

        {catalogItems.length === 0 && (
          <p className="text-xs text-gray-400 text-center mt-8">
            {t('empty')}
          </p>
        )}
      </div>

      {/* Grid controls */}
      <div className="px-4 py-3 border-t border-gray-200 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm text-gray-700">{t('snap')}</span>
          <button
            onClick={toggleSnapToGrid}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
              snapToGrid ? 'bg-blue-600' : 'bg-gray-300'
            }`}
          >
            <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
              snapToGrid ? 'translate-x-5' : 'translate-x-1'
            }`} />
          </button>
        </div>

        {snapToGrid && (
          <div className="space-y-1">
            <span className="text-xs text-gray-500">{t('gridSize', { cm: gridSizeCm })}</span>
            <input
              type="range"
              min={10}
              max={100}
              step={10}
              value={gridSizeCm}
              onChange={(e) => setGridSize(Number(e.target.value))}
              className="w-full"
            />
          </div>
        )}
      </div>
    </div>
  )
}