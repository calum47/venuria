'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import { INTL_TAG, type Locale } from '@/i18n/config'
import { supabase } from '@/lib/supabase/client'
import { changedSinceReview, countable, dietCounts, headcount, needsReading, splitLabels, effective, staffToDietRow, type DietRow } from '@/lib/diets'

const input = 'rounded-lg border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900'
const btn = 'rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const btnPrimary = 'rounded-lg bg-brand-600 px-3 py-1.5 text-sm text-white hover:bg-brand-700 disabled:opacity-50'

export default function DietsApp({ projectId, canEdit, countedAt, initialRows, initialStaff }: { projectId: string; canEdit: boolean; countedAt: string | null; initialRows: DietRow[]; initialStaff: DietRow[] }) {
  const t = useTranslations('Diets')
  const tip = useTranslations('Tips')
  const locale = useLocale() as Locale
  const router = useRouter()
  const [guestRows, setRows] = useState<DietRow[]>(initialRows)
  const [staffRows, setStaffRows] = useState<DietRow[]>(initialStaff)
  const staffIds = useMemo(() => new Set(staffRows.map((r) => r.id)), [staffRows])
  const rows = useMemo(() => [...guestRows, ...staffRows], [guestRows, staffRows])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const listed = useMemo(() => rows.filter(countable), [rows])
  const counts = useMemo(() => dietCounts(rows), [rows])
  const guestHeads = useMemo(() => headcount(guestRows), [guestRows])
  // Staff eat too: they are added to the guests' headcount and to the needs line.
  const heads = useMemo(() => ({
    ...guestHeads,
    expected: guestHeads.expected + staffRows.length,
    byAge: { ...guestHeads.byAge, adult: guestHeads.byAge.adult + staffRows.length },
    withNeeds: guestHeads.withNeeds + staffRows.filter((g) => countable(g) && splitLabels(effective(g)).length > 0).length,
  }), [guestHeads, staffRows])
  const ageLine = (['adult', 'teen', 'child', 'baby'] as const)
    .filter((a) => heads.byAge[a] > 0)
    .map((a) => `${t(`age_${a}`)}: ${heads.byAge[a]}`)
    .join(' · ')
  const unread = listed.filter(needsReading).length
  const changed = listed.filter(changedSinceReview).length

  const count = async () => {
    setError(null)
    setBusy(true)
    try {
      const res = await fetch('/api/guests/diets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ projectId }) })
      const body = (await res.json().catch(() => null)) as { ok?: boolean; reason?: string } | null
      if (!res.ok || !body?.ok) throw new Error(body?.reason === 'not_configured' ? t('notConfigured') : t('countFailed'))
      router.refresh()
      const [{ data }, { data: staff }] = await Promise.all([
        supabase
          .from('guests')
          .select('id, name, dietary, rsvp_status, invitation_status, age_group, diet_ai, diet_ai_source, diet_planner, diet_planner_source')
          .eq('project_id', projectId)
          .order('name'),
        supabase.from('project_staff').select('id, name, dietary, diet_ai, diet_ai_source, diet_planner, diet_planner_source').eq('project_id', projectId).order('name'),
      ])
      if (data) setRows(data as DietRow[])
      if (staff) setStaffRows(staff.map(staffToDietRow))
    } catch (e) {
      setError(e instanceof Error ? e.message : t('countFailed'))
    } finally {
      setBusy(false)
    }
  }

  const saveCorrection = async (g: DietRow, text: string) => {
    const value = text.trim()
    // Same as the AI reading (or empty) → no correction.
    const planner = value === '' || value === (g.diet_ai ?? '') ? null : value.slice(0, 300)
    const patch = { diet_planner: planner, diet_planner_source: planner === null ? null : g.dietary?.trim() ?? null }
    setError(null)
    const isStaff = staffIds.has(g.id)
    const { error: e } = await supabase.from(isStaff ? 'project_staff' : 'guests').update(patch).eq('id', g.id)
    if (e) return setError(e.message)
    const apply = (cur: DietRow[]) => cur.map((x) => (x.id === g.id ? { ...x, ...patch } : x))
    if (isStaff) setStaffRows(apply)
    else setRows(apply)
  }

  const copy = async () => {
    const text = [
      `${t('expected')}: ${heads.expected}${ageLine ? ` (${ageLine})` : ''}`,
      `${t('confirmed')}: ${heads.attending} · ${t('maybe')}: ${heads.maybe} · ${t('noAnswer')}: ${heads.noAnswer}`,
      '',
      ...counts.map((c) => `${c.label}: ${c.count}`),
      `${t('noNeeds')}: ${heads.expected - heads.withNeeds}`,
    ].join('\n')
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="flex items-center gap-2 text-lg font-medium text-gray-900">{t('headcount')}<InfoTip text={tip('dietsHeadcount')} /></h2>
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <p className="font-serif font-semibold text-4xl tabular-nums lining-nums text-gray-900">{heads.expected}</p>
          <p className="text-sm text-gray-600">{ageLine || '—'}</p>
        </div>
        <p className="text-sm text-gray-600">
          {staffRows.length > 0 && <>{t('staffIncluded', { count: staffRows.length })} · </>}{t('confirmed')}: <span className="font-medium tabular-nums text-gray-900">{heads.attending}</span> · {t('maybe')}: <span className="tabular-nums">{heads.maybe}</span> · {t('noAnswer')}: <span className="tabular-nums">{heads.noAnswer}</span> · {t('declined')}: <span className="tabular-nums">{heads.declined}</span>
        </p>
        <p className="text-xs text-gray-500">{t('headcountNote')}{staffRows.length > 0 ? ` ${t('headcountStaffNote')}` : ''}</p>
      </section>

      <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium text-gray-900">{t('counts')}</h2>
            <p className="text-xs text-gray-500">
              {countedAt ? t('lastCounted', { when: new Date(countedAt).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }) : t('neverCounted')}
              {unread > 0 ? ` · ${t('unread', { count: unread })}` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            {canEdit && <button type="button" onClick={count} disabled={busy || listed.length === 0} className={btnPrimary}>{busy ? t('counting') : t('countButton')}</button>}
            {counts.length > 0 && <button type="button" onClick={copy} className={btn + ' !py-1.5 !text-sm'}>{copied ? t('copied') : t('copy')}</button>}
          </div>
        </div>
        {counts.length === 0 ? (
          <p className="text-sm text-gray-500">{listed.length === 0 ? t('noDietary') : t('notCountedYet')}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {counts.map((c) => (
              <li key={c.label} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
                <span className="text-gray-800">{c.label}</span>
                <span className="font-medium tabular-nums text-gray-900">{c.count}</span>
              </li>
            ))}
            <li className="flex items-center justify-between rounded-lg border border-dashed border-gray-200 px-3 py-2 text-sm">
              <span className="text-gray-600">{t('noNeeds')}</span>
              <span className="tabular-nums text-gray-700">{heads.expected - heads.withNeeds}</span>
            </li>
          </ul>
        )}
        <p className="text-xs text-gray-500">{t('countsNote')}</p>
      </section>

      <section className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-medium text-gray-900">{t('check')}</h2>
          {changed > 0 && <p className="text-xs font-medium text-amber-700">{t('changedCount', { count: changed })}</p>}
        </div>
        <p className="text-xs text-gray-500">{t('checkHint')}</p>
        {listed.length === 0 ? (
          <p className="text-sm text-gray-500">{t('noDietary')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-gray-500">
                  <th className="pb-2 pr-2 font-medium">{t('colGuest')}</th>
                  <th className="pb-2 pr-2 font-medium">{t('colText')}</th>
                  <th className="pb-2 pr-2 font-medium">{t('colAi')}</th>
                  <th className="pb-2 font-medium">{t('colPlanner')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 align-top">
                {listed.map((g) => (
                  <tr key={g.id} className={changedSinceReview(g) ? 'bg-amber-50/60' : undefined}>
                    <td className="py-2 pr-2 text-gray-900">{g.name}{staffIds.has(g.id) && <span className="ml-1.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500">{t('staffTag')}</span>}</td>
                    <td className="py-2 pr-2 text-gray-700">
                      <span className="whitespace-pre-line">{g.dietary}</span>
                      {changedSinceReview(g) && <span className="mt-1 block text-[11px] font-medium text-amber-700">{t('changedSinceReview')}</span>}
                      {!changedSinceReview(g) && needsReading(g) && <span className="mt-1 block text-[11px] text-gray-400">{t('notReadYet')}</span>}
                    </td>
                    <td className="py-2 pr-2 text-gray-700">{g.diet_ai ?? '—'}</td>
                    <td className="py-2">
                      {canEdit ? (
                        <CorrectionField row={g} onSave={(v) => saveCorrection(g, v)} />
                      ) : (
                        <span className="text-gray-700">{g.diet_planner ?? '—'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

/** Pre-filled with the planner's correction, or the AI reading to edit; saved when it loses focus. */
function CorrectionField({ row, onSave }: { row: DietRow; onSave: (v: string) => void }) {
  const t = useTranslations('Diets')
  const start = row.diet_planner ?? row.diet_ai ?? ''
  const [value, setValue] = useState(start)
  const [seen, setSeen] = useState(start)
  if (start !== seen) {
    setSeen(start)
    setValue(start)
  }
  const corrected = row.diet_planner !== null
  return (
    <div className="space-y-1">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value.trim() !== start.trim() && onSave(value)}
        maxLength={300}
        placeholder={t('correctionPlaceholder')}
        aria-label={t('colPlanner')}
        className={`${input} w-full ${corrected ? '!border-brand-300 bg-brand-50' : ''}`}
      />
      {corrected && (
        <button type="button" onClick={() => onSave('')} className="text-[11px] text-gray-500 hover:text-gray-900">{t('useAi')}</button>
      )}
    </div>
  )
}
