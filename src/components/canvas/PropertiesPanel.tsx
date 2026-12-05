'use client'

import { useTranslations } from 'next-intl'
import { useLayoutStore } from '@/stores/layoutStore'
import { LayoutObject, ChairSides } from '@/types'
import { DbCatalogItem, DbTableSettingTemplate } from '@/types/db'
import TableSettingSection from './TableSettingSection'
import { generateId } from '@/lib/utils/coordinates'
import { generateChairObjects, getTableChairConfig, calculateChairPositionsFromSides, rotateChairPositions } from '@/lib/utils/seating'

// ─── Component ────────────────────────────────────────────────────────────────

type Props = {
  object: LayoutObject | null
  catalogItems: DbCatalogItem[]
  /** Scoped items a table setting can use (plates, cutlery, glassware, candles, flowers…). */
  settingItems: DbCatalogItem[]
  templates: DbTableSettingTemplate[]
  onManageTemplates: () => void
}

// Quick-rotate presets: the four right angles plus the diagonals between them.
const ROTATION_OPTIONS = [0, 45, 90, 135, 180, 225, 270, 315]

const DEFAULT_SIDES: ChairSides = { top: true, bottom: true, left: true, right: true }

// calculateChairPositionsFromSides returns {x, y, rotationDeg}.
// This maps rotationDeg back to the chairEdge label used in the store.
const ROTATION_TO_EDGE: Record<number, 'top' | 'bottom' | 'left' | 'right'> = {
  180: 'top',
  0:   'bottom',
  90:  'left',
  270: 'right',
}

export default function PropertiesPanel({ object, catalogItems, settingItems, templates, onManageTemplates }: Props) {
  const t = useTranslations('Properties')
  const {
    updateObject,
    removeObjectWithChairs,
    selectObject,
    rotateObjectWithChairs,
    addObjects,
    layoutObjects,
  } = useLayoutStore()

  if (!object) return null

  // ── Derived values ──────────────────────────────────────────────────────────

  const catalogItem       = catalogItems.find((i) => i.id === object.catalogItemId)
  const isTable           = !object.isChairFor && catalogItem?.category !== 'chairs'
  const isRectTable       = isTable && !catalogItem?.name?.toLowerCase().includes('round')
  const tableConfig       = isTable && catalogItem ? getTableChairConfig(catalogItem.name) : null
  const currentChairCount = isTable
    ? layoutObjects.filter((o) => o.isChairFor === object.id).length
    : 0
  const canAddChairs = isTable
    && tableConfig?.acceptsChairs
    && currentChairCount < (tableConfig?.maxChairs ?? 0)
  const currentSides = object.chairSides ?? DEFAULT_SIDES

  // ── Handlers ────────────────────────────────────────────────────────────────

  const handleDelete = () => {
    removeObjectWithChairs(object.id)
    selectObject(null)
  }

  const handleAddChairs = (count: number) => {
    if (!catalogItem) return
    const chairItem = catalogItems.find((i) => i.category === 'chairs')
      ?? catalogItems.find((i) => i.name.toLowerCase().includes('chair'))
    if (!chairItem) return

    const isRound  = catalogItem.name.toLowerCase().includes('round')
    const newTotal = currentChairCount + count

    if (isRound) {
      const allChairs = generateChairObjects(
        object,
        catalogItem.width_cm,
        catalogItem.depth_cm,
        true,
        newTotal,
        chairItem.id,
        chairItem.width_cm,
        chairItem.depth_cm,
      )
      // Spread every chair evenly for the new total (existing chairs keep their ids, so seated guests stay seated).
      layoutObjects.filter((o) => o.isChairFor === object.id).forEach((chair, i) => {
        const pos = allChairs[i]
        if (pos) updateObject(chair.id, { positionCm: pos.positionCm, rotationDeg: pos.rotationDeg })
      })
      const newChairs = allChairs.slice(currentChairCount)
      updateObject(object.id, {
        chairCount: newTotal,
        chairCatalogItemId: chairItem.id,
        chairIds: [...(object.chairIds ?? []), ...newChairs.map((c) => c.id)],
      })
      addObjects(newChairs)
    } else {
      // Recalculate all positions for the new total, then reposition existing + create new
      const unrotated = calculateChairPositionsFromSides(
        object.positionCm.x,
        object.positionCm.y,
        catalogItem.width_cm,
        catalogItem.depth_cm,
        newTotal,
        chairItem.depth_cm,
        currentSides,
      )
      // Edge comes from the unrotated angle; position and angle follow the table's rotation.
      const edges = unrotated.map((p) => ROTATION_TO_EDGE[p.rotationDeg] ?? 'top')
      const positions = rotateChairPositions(unrotated, object.positionCm.x, object.positionCm.y, object.rotationDeg ?? 0)

      const existingChairs = layoutObjects.filter((o) => o.isChairFor === object.id)
      existingChairs.forEach((chair, i) => {
        const pos = positions[i]
        if (!pos) return
        updateObject(chair.id, {
          positionCm: { x: pos.x, y: pos.y },
          rotationDeg: pos.rotationDeg,
          chairEdge: edges[i],
        })
      })

      const newChairObjects = positions.slice(currentChairCount).map((pos, k) => ({
        id: generateId(),
        catalogItemId: chairItem.id,
        positionCm: { x: pos.x, y: pos.y },
        rotationDeg: pos.rotationDeg,
        quantity: 1,
        isChairFor: object.id,
        chairEdge: edges[currentChairCount + k],
      }))

      updateObject(object.id, {
        chairCount: newTotal,
        chairCatalogItemId: chairItem.id,
        chairIds: [...(object.chairIds ?? []), ...newChairObjects.map((c) => c.id)],
      })
      addObjects(newChairObjects)
    }
  }

  const handleSideToggle = (side: keyof ChairSides) => {
    if (!catalogItem) return

    const newSides: ChairSides = { ...currentSides, [side]: !currentSides[side] }

    // Don't allow disabling the last remaining side
    if (!Object.values(newSides).some(Boolean)) return

    // Prefer the chair item originally used for this table
    const chairItem = catalogItems.find((i) => i.id === object.chairCatalogItemId)
      ?? catalogItems.find((i) => i.category === 'chairs')
      ?? catalogItems.find((i) => i.name.toLowerCase().includes('chair'))
    if (!chairItem) return

    const existingChairs = layoutObjects.filter((o) => o.isChairFor === object.id)
    if (existingChairs.length === 0) return

    // calculateChairPositionsFromSides returns {x, y, rotationDeg} — NOT {positionCm, chairEdge}.
    // We must map x/y → positionCm and derive chairEdge from rotationDeg via ROTATION_TO_EDGE.
    const unrotated = calculateChairPositionsFromSides(
      object.positionCm.x,
      object.positionCm.y,
      catalogItem.width_cm,
      catalogItem.depth_cm,
      existingChairs.length,
      chairItem.depth_cm,
      newSides,
    )
    // Positions are worked out for an unrotated table, then turned with it (otherwise a rotated table's chairs land
    // where they would be at 0°). The edge comes from the unrotated angle.
    const edges = unrotated.map((p) => ROTATION_TO_EDGE[p.rotationDeg] ?? 'top')
    const positions = rotateChairPositions(unrotated, object.positionCm.x, object.positionCm.y, object.rotationDeg ?? 0)

    existingChairs.forEach((chair, i) => {
      const pos = positions[i]
      if (!pos) return
      updateObject(chair.id, {
        positionCm: { x: pos.x, y: pos.y },   // x/y → positionCm
        rotationDeg: pos.rotationDeg,
        chairEdge: edges[i],
      })
    })

    // Save the new side config on the table itself
    updateObject(object.id, {
      chairSides: newSides,
      chairCatalogItemId: chairItem.id,
    })
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  const isRealTable   = !object.isChairFor && catalogItem?.category === 'tables'
  const settingCount  = object.tableSetting?.items.length ?? 0
  const showSeating   = isTable && (currentChairCount > 0 || canAddChairs)
  const currentRotation = ((Math.round(object.rotationDeg) % 360) + 360) % 360

  // Another table in this room already uses this label (ignoring case): guests would see "Familia (8)".
  const labelKey = object.tableLabel?.trim().toLocaleLowerCase()
  const labelRepeated = isTable && !!labelKey && layoutObjects.some(
    (o) => o.id !== object.id && !o.isChairFor && o.tableLabel?.trim().toLocaleLowerCase() === labelKey,
  )

  return (
    <div className="w-72 3xl:w-80 h-full bg-white border-l border-gray-200 flex flex-col">

      {/* Header: what is selected, its size, and (for tables) its label */}
      <div className="px-4 pt-4 pb-3 border-b border-gray-200 space-y-2">
        <div>
          <p className="text-[11px] text-gray-400 uppercase tracking-wide">{t('selected')}</p>
          <h3 className="font-semibold text-gray-800 mt-0.5 leading-snug">
            {catalogItem?.name ?? object.catalogItemId}
          </h3>
          {catalogItem && (
            <p className="text-xs text-gray-400 mt-0.5">{catalogItem.width_cm} × {catalogItem.depth_cm} cm</p>
          )}
        </div>
        {isTable && (
          <input
            type="text"
            aria-label={t('tableLabelAria')}
            placeholder={t('tableLabelPlaceholder')}
            value={object.tableLabel ?? ''}
            onChange={(e) => updateObject(object.id, { tableLabel: e.target.value || undefined })}
            className="w-full min-w-0 text-sm border border-gray-200 rounded-lg px-2 py-1.5
                       focus:outline-none focus:border-blue-400"
          />
        )}
        {labelRepeated && (
          <p className="text-xs text-amber-700">{t('tableLabelRepeated')}</p>
        )}
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden">

        {/* Rotation and seating */}
        <Section title={t('rotationSeating')} hint={showSeating ? t('chairsHint', { count: currentChairCount }) : undefined}>
          <div>
            <p className="text-[11px] text-gray-400 mb-1">{t('rotation')}</p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => rotateObjectWithChairs(object.id, (currentRotation + 270) % 360)}
                aria-label={t('rotateLeft')}
                title={t('rotateLeft')}
                className="w-8 py-1 text-sm rounded-lg border border-gray-200 text-gray-600 hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700 transition-colors"
              >
                ↺
              </button>
              <select
                value={currentRotation}
                onChange={(e) => rotateObjectWithChairs(object.id, Number(e.target.value))}
                aria-label={t('rotation')}
                className="flex-1 min-w-0 text-xs py-1.5 px-2 rounded-lg border border-gray-200 text-gray-700 bg-white focus:outline-none focus:border-blue-400"
              >
                {(ROTATION_OPTIONS.includes(currentRotation) ? ROTATION_OPTIONS : [...ROTATION_OPTIONS, currentRotation].sort((x, y) => x - y)).map((deg) => (
                  <option key={deg} value={deg}>{deg}°</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => rotateObjectWithChairs(object.id, (currentRotation + 90) % 360)}
                aria-label={t('rotateRight')}
                title={t('rotateRight')}
                className="w-8 py-1 text-sm rounded-lg border border-gray-200 text-gray-600 hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700 transition-colors"
              >
                ↻
              </button>
            </div>
          </div>

          {showSeating && (
            <>
              {isRectTable && currentChairCount > 0 && (
                <div>
                  <p className="text-[11px] text-gray-400 mb-1">{t('chairSides')}</p>
                  <div className="grid grid-cols-4 gap-1">
                    {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                      <button
                        key={side}
                        onClick={() => handleSideToggle(side)}
                        className={`text-xs py-1.5 rounded-lg border capitalize transition-colors ${
                          currentSides[side]
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                        }`}
                      >
                        {t(`side.${side}`)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {canAddChairs && (
                <div>
                  <p className="text-[11px] text-gray-400 mb-1">
                    {t('addChairs')} <span className="text-gray-300">({currentChairCount}/{tableConfig?.maxChairs})</span>
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {[1, 2, 4]
                      .filter((n) => currentChairCount + n <= (tableConfig?.maxChairs ?? 0))
                      .map((n) => (
                        <button
                          key={n}
                          onClick={() => handleAddChairs(n)}
                          className="text-xs py-1.5 rounded-lg border border-gray-200 text-gray-600
                                     hover:bg-green-50 hover:border-green-400 hover:text-green-700 transition-colors"
                        >
                          +{n}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              {currentChairCount > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-600">{t('mirrorDrag')}</span>
                  <button
                    onClick={() => updateObject(object.id, { mirrorEnabled: !(object.mirrorEnabled ?? true) })}
                    aria-label={t('mirrorDragAria')}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                      (object.mirrorEnabled ?? true) ? 'bg-blue-600' : 'bg-gray-300'
                    }`}
                  >
                    <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                      (object.mirrorEnabled ?? true) ? 'translate-x-5' : 'translate-x-1'
                    }`} />
                  </button>
                </div>
              )}
            </>
          )}
        </Section>

        {/* Table setting — real tables only (not chairs, not placed decorations) */}
        {isRealTable && (
          <Section title={t('tableSetting')} hint={settingCount > 0 ? t('itemsHint', { count: settingCount }) : t('none')}>
            <TableSettingSection
              object={object}
              catalogItems={catalogItems}
              settingItems={settingItems}
              templates={templates}
              onManageTemplates={onManageTemplates}
            />
          </Section>
        )}

        {/* Note */}
        {isTable && (
          <Section title={t('note')} hint={object.tableNote ? t('added') : undefined} defaultOpen={!!object.tableNote}>
            <textarea
              aria-label={t('tableNoteAria')}
              placeholder={t('tableNotePlaceholder')}
              value={object.tableNote ?? ''}
              onChange={(e) => updateObject(object.id, { tableNote: e.target.value || undefined })}
              rows={3}
              className="w-full min-w-0 text-sm border border-gray-200 rounded-lg px-2 py-1.5
                         focus:outline-none focus:border-blue-400 resize-none"
            />
          </Section>
        )}
      </div>

      {/* Delete */}
      <div className="p-4 border-t border-gray-200">
        <button
          onClick={handleDelete}
          className="w-full py-2 text-sm text-red-500 border border-red-200
                     rounded-lg hover:bg-red-50 transition-colors"
        >
          {t('removeFromLayout')}
        </button>
      </div>
    </div>
  )
}

// ─── Collapsible section ──────────────────────────────────────────────────────

function Section({
  title,
  hint,
  defaultOpen = true,
  children,
}: {
  title: string
  hint?: string
  defaultOpen?: boolean
  children: React.ReactNode
}) {
  return (
    <details open={defaultOpen} className="group border-b border-gray-100">
      <summary className="flex items-center gap-2 px-4 py-2.5 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden hover:bg-gray-50">
        <span className="text-[9px] text-gray-400 transition-transform group-open:rotate-90">▶</span>
        <span className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{title}</span>
        {hint && <span className="ml-auto text-[11px] text-gray-400">{hint}</span>}
      </summary>
      <div className="px-4 pb-4 space-y-3">{children}</div>
    </details>
  )
}
