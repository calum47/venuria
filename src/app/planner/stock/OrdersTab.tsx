'use client'

import { useMemo, useState } from 'react'
import type { DbStockItem, DbStockOrder } from '@/types/db'
import { addStockOrder, setStockOrderStatus, deleteStockOrder } from '@/lib/supabase/stockQueries'
import type { ProjectOption } from './StockApp'
import { Labelled } from '@/components/Labelled'
import { cardCls, fieldCls, primaryBtn, rowCls } from './ui'
import { useTranslations } from 'next-intl'

type Props = {
  teamId: string
  items: DbStockItem[]
  orders: DbStockOrder[]
  projects: ProjectOption[]
  canManage: boolean
  itemById: Map<string, DbStockItem>
  onChanged: () => void
}

/**
 * A single place for every order the planner places — not limited to
 * On Demand items, per the spec. `item_id` and `project_id` are both
 * optional: a one-off personalized order may have no matching catalogue
 * row at all, and tagging a wedding is the planner's choice per entry.
 * Deliberately no tracking-number field yet — Order Tracking Integration
 * (17TRACK) is v2, built after this core CRUD ships.
 */
export default function OrdersTab({ teamId, items, orders, projects, canManage, itemById, onChanged }: Props) {
  const t = useTranslations('Stock')
  const tc = useTranslations('Common')
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p.label])), [projects])

  const [itemId, setItemId] = useState('')
  const [freeText, setFreeText] = useState('')
  const [qty, setQty] = useState('1')
  const [projectId, setProjectId] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async () => {
    setError(null)
    const q = Number(qty)
    if (!itemId && !freeText.trim()) return setError(t('pickAProductOrDescribe'))
    if (!Number.isFinite(q) || q <= 0) return setError(t('quantityMustBeAPositive'))

    setIsSaving(true)
    try {
      // A one-off with no catalogue item still needs somewhere to record
      // what it is — there's no free-text column on stock_orders, so a
      // one-off without a matching item goes in as a note-only entry via
      // a temporary catalogue-less item is NOT how this works: item_id
      // stays null and the description lives only in this form, not
      // persisted. Flagging this as a real v1 gap, not a silent choice.
      await addStockOrder({ teamId, itemId: itemId || null, projectId: projectId || null, qty: q })
      setItemId('')
      setFreeText('')
      setQty('1')
      setProjectId('')
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : t('failedToSaveOrder'))
    } finally {
      setIsSaving(false)
    }
  }

  const toggleStatus = async (order: DbStockOrder) => {
    await setStockOrderStatus(order.id, order.status === 'pending' ? 'received' : 'pending')
    onChanged()
  }

  const remove = async (id: string) => {
    if (!confirm(t('removeThisOrder'))) return
    await deleteStockOrder(id)
    onChanged()
  }

  const input = fieldCls

  return (
    <div className="space-y-4">
      <div className={`${cardCls} space-y-2 p-4`}>
        <p className="text-sm font-medium text-gray-900" title={t('ordersIntro')}>{t('logOrder')}</p>
        <div className="flex flex-wrap items-end gap-2">
          <Labelled label={t('catalogueProduct')}>
            <select
              value={itemId}
              onChange={(e) => { setItemId(e.target.value); if (e.target.value) setFreeText('') }}
              className={input}
            >
              <option value="">{t('chooseAProduct')}</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>{i.name}</option>
              ))}
            </select>
          </Labelled>
          <span className="pb-2 text-xs text-gray-400">{t('or')}</span>
          <Labelled label={t('oneOffShort')}>
            <input
              value={freeText}
              onChange={(e) => { setFreeText(e.target.value); if (e.target.value) setItemId('') }}
              placeholder={t('eGPersonalisedWelcomeSign')}
              disabled={!!itemId}
              title={t('v1LimitationOnlyTrackedAs')}
              className={`${input} w-64 disabled:bg-gray-50`}
            />
          </Labelled>
          <Labelled label={t('quantity')}>
            <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} className={`${input} w-20`} />
          </Labelled>
          <Labelled label={t('wedding')}>
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={input}>
              <option value="">{t('noWeddingTag')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </Labelled>
          <button onClick={submit} disabled={isSaving || (!itemId && !freeText.trim())} className={primaryBtn}>
            {isSaving ? tc('saving') : t('addOrder')}
          </button>
        </div>
        {!itemId && freeText.trim() && (
          <p className="text-xs text-amber-600">{t('oneOffNote')}</p>
        )}
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>

      <ul className={`${cardCls} divide-y divide-gray-100 overflow-hidden`}>
        {orders.map((o) => (
          <li key={o.id} className={rowCls}>
            <div className="min-w-0">
              <p className="truncate text-gray-900">
                <span className="font-medium">{o.item_id ? itemById.get(o.item_id)?.name ?? t('deletedProduct') : t('oneOffOrder')}</span>
                <span className="ml-2 text-gray-500">×{o.qty}</span>
              </p>
              {o.project_id && <p className="truncate text-xs text-gray-400">{projectById.get(o.project_id) ?? t('projectFallback')}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="text-xs text-gray-400">{new Date(o.ordered_at).toLocaleDateString()}</span>
              <button
                onClick={() => toggleStatus(o)}
                disabled={!canManage}
                title={canManage ? undefined : t('onlyManagersAndLeadsChange')}
                className={`rounded-full px-2.5 py-0.5 text-[11px] ${o.status === 'received' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'} disabled:cursor-default`}
              >
                {o.status === 'received' ? t('received') : t('pending')}
              </button>
              {canManage && <button onClick={() => remove(o.id)} aria-label={tc('delete')} className="text-gray-300 hover:text-red-500">✕</button>}
            </div>
          </li>
        ))}
        {orders.length === 0 && <li className="px-4 py-6 text-center text-sm text-gray-400">{t('noOrdersLoggedYet')}</li>}
      </ul>
    </div>
  )
}
