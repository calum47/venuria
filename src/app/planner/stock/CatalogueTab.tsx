'use client'

import { useMemo, useState } from 'react'
import type { DbStockGroup, DbStockItem } from '@/types/db'
import { Labelled } from '@/components/Labelled'
import { fieldCls, primaryBtn } from './ui'
import EmojiPicker from './EmojiPicker'
import {
  createStockGroup,
  deleteStockGroup,
  createStockItem,
  updateStockItem,
  deleteStockItem,
  uploadStockPhoto,
  type StockItemInput,
} from '@/lib/supabase/stockQueries'
import { money } from './StockApp'
import { useTranslations } from 'next-intl'

type Props = {
  teamId: string
  currency: string
  items: DbStockItem[]
  groups: DbStockGroup[]
  canManage: boolean
  /** itemId → units out with clients (reusable items awaiting return) */
  outByItem: Map<string, number>
  /** itemId → units ever sold */
  soldByItem: Map<string, number>
  onItemsChanged: () => void
  onGroupsChanged: () => void
}

export default function CatalogueTab({ teamId, currency, items, groups, canManage, outByItem, soldByItem, onItemsChanged, onGroupsChanged }: Props) {
  const t = useTranslations('Stock')
  const [activeGroup, setActiveGroup] = useState<string | 'all'>('all')
  const [editing, setEditing] = useState<DbStockItem | 'new' | null>(null)
  const [newGroupName, setNewGroupName] = useState('')
  const [addingGroup, setAddingGroup] = useState(false)

  const visible = activeGroup === 'all' ? items : items.filter((i) => i.group_id === activeGroup)
  const groupName = useMemo(() => new Map(groups.map((g) => [g.id, g.name])), [groups])

  const addGroup = async () => {
    const name = newGroupName.trim()
    if (!name) return
    setNewGroupName('')
    await createStockGroup(teamId, name)
    onGroupsChanged()
  }

  const removeGroup = async (id: string) => {
    if (!confirm(t('removeThisGroupItemsKeep'))) return
    if (activeGroup === id) setActiveGroup('all')
    await deleteStockGroup(id)
    onGroupsChanged()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip active={activeGroup === 'all'} onClick={() => setActiveGroup('all')}>
          {t('allCount', { count: items.length })}
        </Chip>
        {groups.map((g) => (
          <div key={g.id} className="group relative">
            <Chip active={activeGroup === g.id} onClick={() => setActiveGroup(g.id)}>
              {g.name} ({items.filter((i) => i.group_id === g.id).length})
            </Chip>
            {canManage && <button
              onClick={() => removeGroup(g.id)}
              title={t('removeGroup')}
              className="absolute -right-1 -top-1 hidden group-hover:flex w-3.5 h-3.5 items-center justify-center rounded-full bg-gray-400 text-white text-[9px] leading-none"
            >
              ✕
            </button>}
          </div>
        ))}
        {canManage && (addingGroup ? (
          <input
            autoFocus
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { addGroup(); setAddingGroup(false) }
              if (e.key === 'Escape') { setNewGroupName(''); setAddingGroup(false) }
            }}
            onBlur={() => { if (!newGroupName.trim()) setAddingGroup(false) }}
            placeholder={t('eGCentrepieces')}
            aria-label={t('newGroupPressEnter')}
            title={t('newGroupPressEnter')}
            className="w-36 rounded-full border border-dashed border-gray-300 px-3 py-1 text-xs text-gray-700 focus:outline-none"
          />
        ) : (
          <button onClick={() => setAddingGroup(true)} className="rounded-full border border-dashed border-gray-300 px-3 py-1 text-xs text-gray-500 hover:bg-gray-50">{t('newGroup')}</button>
        ))}
        {canManage && <button onClick={() => setEditing('new')} className={`ml-auto ${primaryBtn}`}>{t('addProductBtn')}</button>}
        {!canManage && <span className="ml-auto text-xs text-gray-400">{t('viewOnlyManagersAndLeads')}</span>}
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-gray-400 py-8 text-center">{activeGroup === 'all' ? t('noProductsYet') : t('noProductsInGroup')}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {visible.map((item) => (
            <ItemCard key={item.id} item={item} currency={currency} groupName={groupName.get(item.group_id ?? '')} out={outByItem.get(item.id) ?? 0} sold={soldByItem.get(item.id) ?? 0} showPrices={canManage} onClick={canManage ? () => setEditing(item) : () => {}} />
          ))}
        </div>
      )}

      {editing && (
        <EditProductModal
          teamId={teamId}
          groups={groups}
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); onItemsChanged() }}
          onDeleted={() => { setEditing(null); onItemsChanged() }}
        />
      )}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`text-xs px-3 py-1 rounded-full border transition-colors ${
        active ? 'bg-brand-600 text-white border-brand-600' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
      }`}
    >
      {children}
    </button>
  )
}

/** The selling price box was filled in (an empty box is not the same as 0). */
function sellPriceEntered(raw: string): boolean {
  return raw.trim() !== '' && Number.isFinite(Number(raw))
}

function ItemCard({
  item,
  currency,
  groupName,
  out,
  sold,
  showPrices,
  onClick,
}: {
  item: DbStockItem
  currency: string
  groupName: string | undefined
  out: number
  sold: number
  /** Managers and leads only — Members never see prices or margin (migration 036). */
  showPrices: boolean
  onClick: () => void
}) {
  const t = useTranslations('Stock')
  const margin = item.sell_price > 0 ? ((item.sell_price - item.cost_price) / item.sell_price) * 100 : 0
  const low = !item.on_demand && item.current_stock <= item.min_stock_alert

  return (
    <button
      onClick={onClick}
      className="space-y-2 rounded-2xl border border-gray-200 bg-white p-3 text-left shadow-sm transition-colors hover:border-brand-300"
    >
      <div className="flex items-center gap-2.5">
        <Icon item={item} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-gray-900">{item.name}</p>
          {groupName && <p className="truncate text-[11px] text-gray-400">{groupName}</p>}
        </div>
        {item.on_demand ? (
          <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500">{t('onDemandLabel')}</span>
        ) : (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${low ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>
            {t('countInStock', { count: item.current_stock })}
          </span>
        )}
      </div>
      {showPrices && (
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-gray-900">{money(item.sell_price, currency)}</span>
          <span className="truncate text-[11px] text-gray-400" title={`${t('weightedAverageOfEverythingBought')} · ${t('marginOnTheAverageCost')}`}>
            {t('costAndMargin', { cost: money(item.cost_price, currency), pct: margin.toFixed(0) })}
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-2 text-[11px] text-gray-400">
        <span>{sold > 0 || showPrices ? t('countSold', { count: sold }) : ''}</span>
        {item.reusable && (
          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-brand-800">{out > 0 ? t('reusableOut', { count: out }) : t('reusableLabel')}</span>
        )}
      </div>
    </button>
  )
}

function Icon({ item }: { item: DbStockItem }) {
  if (item.icon_type === 'photo' && item.icon_value) {
    // eslint-disable-next-line @next/next/no-img-element -- external Supabase Storage URL, not a local asset
    return <img src={item.icon_value} alt="" className="h-9 w-9 shrink-0 rounded-xl object-cover" />
  }
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-50 text-lg">
      {item.icon_value || '📦'}
    </span>
  )
}

// ─── Edit Product modal ────────────────────────────────────────────────────────

function EditProductModal({
  teamId,
  groups,
  item,
  onClose,
  onSaved,
  onDeleted,
}: {
  teamId: string
  groups: DbStockGroup[]
  item: DbStockItem | null
  onClose: () => void
  onSaved: () => void
  onDeleted: () => void
}) {
  const t = useTranslations('Stock')
  const tc = useTranslations('Common')
  const [name, setName] = useState(item?.name ?? '')
  const [groupId, setGroupId] = useState(item?.group_id ?? '')
  const [iconType, setIconType] = useState<'emoji' | 'photo'>(item?.icon_type ?? 'emoji')
  const [emoji, setEmoji] = useState(item?.icon_type === 'emoji' ? item?.icon_value ?? '' : '')
  const [photoUrl, setPhotoUrl] = useState(item?.icon_type === 'photo' ? item?.icon_value ?? null : null)
  const [costPrice, setCostPrice] = useState(String(item?.cost_price ?? ''))
  const [sellPrice, setSellPrice] = useState(String(item?.sell_price ?? ''))
  const [minStockAlert, setMinStockAlert] = useState(String(item?.min_stock_alert ?? 0))
  const [onDemand, setOnDemand] = useState(item?.on_demand ?? false)
  const [reusable, setReusable] = useState(item?.reusable ?? false)
  const [notes, setNotes] = useState(item?.notes ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [pickingEmoji, setPickingEmoji] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handlePhoto = async (file: File | undefined) => {
    if (!file) return
    setIsUploading(true)
    setError(null)
    try {
      const url = await uploadStockPhoto(teamId, file)
      setPhotoUrl(url)
      setIconType('photo')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('photoUploadFailed'))
    } finally {
      setIsUploading(false)
    }
  }

  const save = async () => {
    setError(null)
    if (!name.trim()) return setError(t('nameIsRequired'))
    const cost = Number(costPrice)
    const sell = Number(sellPrice)
    if (Number.isNaN(cost) || Number.isNaN(sell)) return setError(t('pricesMustBeNumbers'))
    // A new product must say what it will be sold for (use 0 if it is given away). Editable later.
    if (!item && !sellPriceEntered(sellPrice)) return setError(t('enterTheSellingPriceFor'))

    const input: Omit<StockItemInput, 'teamId'> = {
      groupId: groupId || null,
      name: name.trim(),
      iconType,
      iconValue: iconType === 'photo' ? photoUrl : emoji.trim() || null,
      costPrice: cost,
      sellPrice: sell,
      minStockAlert: Number(minStockAlert) || 0,
      onDemand,
      reusable: onDemand ? false : reusable,
      notes: notes.trim() || null,
    }

    setIsSaving(true)
    try {
      if (item) await updateStockItem(item.id, input)
      else await createStockItem({ teamId, ...input })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToSave'))
    } finally {
      setIsSaving(false)
    }
  }

  const remove = async () => {
    if (!item) return
    if (!confirm(t('deleteNameThisAlsoRemoves', { name: item.name }))) return
    setIsSaving(true)
    try {
      await deleteStockItem(item.id)
      onDeleted()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToDelete'))
      setIsSaving(false)
    }
  }

  const input = `w-full ${fieldCls}`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-4">
      <div className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <h3 className="text-lg font-medium text-gray-900">{item ? t('editProduct') : t('addProduct')}</h3>

        <div className="flex items-center gap-3">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gray-50 text-3xl">
            {iconType === 'photo' && photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" className="w-full h-full object-cover" />
            ) : (
              emoji || '📦'
            )}
          </div>
          <div className="flex-1 space-y-2">
            <div className="flex gap-1.5 text-xs">
              <button type="button" aria-pressed={iconType === 'emoji'} onClick={() => setIconType('emoji')} className={`rounded-full border px-3 py-1 ${iconType === 'emoji' ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`}>{t('emoji')}</button>
              <button type="button" aria-pressed={iconType === 'photo'} onClick={() => setIconType('photo')} className={`rounded-full border px-3 py-1 ${iconType === 'photo' ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`}>{t('photo')}</button>
            </div>
            {iconType === 'emoji' ? (
              <div className="relative">
                <Labelled label={t('emojiShownOnTheProduct')}>
                  <div className="flex items-center gap-1.5">
                    <input value={emoji} onChange={(e) => setEmoji(e.target.value)} placeholder="📦" maxLength={4} className={input} />
                    {/* Computers only: phones have their own emoji keyboard. */}
                    <button type="button" onClick={() => setPickingEmoji((v) => !v)} aria-expanded={pickingEmoji} aria-label={t('emojiOpen')} title={t('emojiOpen')} className="hidden shrink-0 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm hover:bg-gray-50 md:block">😊</button>
                  </div>
                </Labelled>
                {pickingEmoji && <EmojiPicker onPick={setEmoji} onClose={() => setPickingEmoji(false)} />}
              </div>
            ) : (
              <label className={`inline-block cursor-pointer rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50 ${isUploading ? 'opacity-50' : ''}`}>
                {isUploading ? tc('saving') : t('choosePhoto')}
                <input type="file" accept="image/*" onChange={(e) => { handlePhoto(e.target.files?.[0]); e.target.value = '' }} disabled={isUploading} className="sr-only" />
              </label>
            )}
          </div>
        </div>

        <Labelled label={tc('name')}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('eGGoldCandleHolder')} className={input} />
        </Labelled>

        <Labelled label={t('group')}>
          <select value={groupId} onChange={(e) => setGroupId(e.target.value)} className={input}>
            <option value="">{t('ungrouped')}</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
          </select>
        </Labelled>

        <div className="grid grid-cols-2 gap-3">
          <Labelled label={item ? t('avgCost') : t('startingCostOptional')}>
            <input type="number" step="0.0001" min="0" value={costPrice} onChange={(e) => setCostPrice(e.target.value)} className={input} />
          </Labelled>
          <Labelled label={item ? t('sellingPrice') : t('sellingPriceRequired')}>
            <input type="number" step="0.01" min="0" value={sellPrice} onChange={(e) => setSellPrice(e.target.value)} placeholder="0.00" className={input} />
          </Labelled>
        </div>
        <p className="-mt-2 text-[11px] text-gray-400">{t('costHint')}</p>

        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={onDemand} onChange={(e) => { setOnDemand(e.target.checked); if (e.target.checked) setReusable(false) }} className="mt-0.5 rounded-lg border-gray-300" />
          <span>{t('onDemandLabel')}<span className="block text-[11px] text-gray-400">{t('onDemandHint')}</span></span>
        </label>

        {!onDemand && (
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={reusable} onChange={(e) => setReusable(e.target.checked)} className="mt-0.5 rounded-lg border-gray-300" />
            <span>{t('reusableLabel')}<span className="block text-[11px] text-gray-400">{t('reusableHint')}</span></span>
          </label>
        )}

        {!onDemand && (
          <Labelled label={t('lowStockAt')}>
            <input type="number" value={minStockAlert} onChange={(e) => setMinStockAlert(e.target.value)} placeholder="e.g. 5" className={input} />
          </Labelled>
        )}

        <Labelled label={t('notesOptional')}>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder={t('eGComesInSets')} className={input} />
        </Labelled>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex items-center gap-2 pt-1">
          {item && (
            <button onClick={remove} disabled={isSaving} className="mr-auto text-sm text-red-500 hover:text-red-700">
              {tc('delete')}
            </button>
          )}
          <span className={item ? '' : 'flex-1'} />
          <button onClick={onClose} className="rounded-full border border-gray-200 px-4 py-1.5 text-sm text-gray-600 hover:bg-gray-50">
            {tc('cancel')}
          </button>
          <button onClick={save} disabled={isSaving || isUploading} className={primaryBtn}>
            {isSaving ? tc('saving') : tc('save')}
          </button>
        </div>
      </div>
    </div>
  )
}
