'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { updateProjectDates, updateProjectCoupleNames, setProjectAssignees, setProjectVisibility } from './actions'
import { suggestDueBy } from '@/lib/projectDates'
import type { ProjectRowData } from './ProjectRow'

type Props = {
  project: Pick<ProjectRowData, 'id' | 'coupleNames' | 'event_date' | 'due_by' | 'assignees' | 'visibility' | 'creatorId' | 'creatorName'>
  meId: string
  canAssign: boolean
  canToggleVisibility: boolean
  teammates: { id: string; name: string }[]
  className?: string
  /** Hidden when not given (Project settings keeps the form open). */
  onCancel?: () => void
  onSaved?: () => void
}

/** Names, dates, assignees and visibility of one project with a single Save. Used on the Home card (Edit) and in Project settings. */
export default function ProjectDetailsForm({ project, meId, canAssign, canToggleVisibility, teammates, className = '', onCancel, onSaved }: Props) {
  const tc = useTranslations('Common')
  const tx = useTranslations('Planner')
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [names, setNames] = useState(project.coupleNames ?? '')
  const [eventDate, setEventDate] = useState(project.event_date ?? '')
  const [dueBy, setDueBy] = useState(project.due_by ?? '')
  const [picked, setPicked] = useState<string[]>(project.assignees.map((a) => a.id))
  const [vis, setVis] = useState<'private' | 'public'>(project.visibility)

  const currentIds = project.assignees.map((a) => a.id)
  const dirty = {
    names: names.trim() !== (project.coupleNames ?? '').trim(),
    dates: eventDate !== (project.event_date ?? '') || dueBy !== (project.due_by ?? ''),
    vis: canToggleVisibility && vis !== project.visibility,
    people: canAssign && (picked.length !== currentIds.length || picked.some((id) => !currentIds.includes(id))),
  }
  const needOnePerson = canAssign && picked.length === 0

  // One Save for the whole panel: each changed part goes through its own server action.
  // People go last: a Lead or Manager removing themselves could lose access to the project mid-way.
  const save = () => {
    setError(null)
    startTransition(async () => {
      const steps: [boolean, (fd: FormData) => Promise<{ error?: string }>, Record<string, string | string[]>][] = [
        [dirty.names, updateProjectCoupleNames, { coupleNames: names }],
        [dirty.dates, updateProjectDates, { eventDate, dueBy }],
        [dirty.vis, setProjectVisibility, { visibility: vis }],
        [dirty.people, setProjectAssignees, { plannerIds: picked }],
      ]
      for (const [changed, action, fields] of steps) {
        if (!changed) continue
        const fd = new FormData()
        fd.set('projectId', project.id)
        for (const [key, value] of Object.entries(fields)) for (const v of Array.isArray(value) ? value : [value]) fd.append(key, v)
        const result = await action(fd)
        if (result.error) {
          setError(result.error)
          router.refresh()
          return
        }
      }
      onSaved?.()
      router.refresh()
    })
  }

  const fieldClass = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900'
  const who = tx('createdByName', { name: project.creatorId === meId ? tx('nameYou', { name: project.creatorName }) : project.creatorName })

  return (
    <div className={`space-y-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3 ${className}`}>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <label className="flex flex-col gap-1 text-[11px] text-gray-500">
          {tx('coupleSNames')}
          <input value={names} onChange={(e) => setNames(e.target.value)} maxLength={80} required className={`${fieldClass} w-full`} />
        </label>
        <label className="flex flex-col gap-1 text-[11px] text-gray-500">
          {tc('eventDate')}
          <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className={fieldClass} />
        </label>
        <div className="flex flex-col gap-1 text-[11px] text-gray-500">
          <span className="flex items-baseline justify-between gap-3">
            <label htmlFor={`due-${project.id}`}>{tc('dueBy')}</label>
            {eventDate && (
              <button type="button" onClick={() => setDueBy(suggestDueBy(eventDate))} title={tx('twoWeeksBeforeTheEvent')} className="hover:text-gray-800">
                ↺ {tx('resetDueBy')}
              </button>
            )}
          </span>
          <input id={`due-${project.id}`} type="date" value={dueBy} onChange={(e) => setDueBy(e.target.value)} className={fieldClass} />
        </div>
      </div>

      {(canAssign || canToggleVisibility) && (
        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
          {canAssign && (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-gray-500">{tx('assignedToAnyNumber')}</span>
              <div className="flex flex-wrap gap-1.5">
                {teammates.map((t) => {
                  const on = picked.includes(t.id)
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={on}
                      disabled={isPending}
                      onClick={() => setPicked(on ? picked.filter((x) => x !== t.id) : [...picked, t.id])}
                      className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`}
                    >
                      {on && '✓ '}{t.id === meId ? tx('nameYou', { name: t.name }) : t.name}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {canToggleVisibility && (
            <div className="flex flex-col gap-1">
              <span className="text-[11px] text-gray-500">{tx('visibility')}</span>
              <div role="group" aria-label={tx('visibility')} className="flex overflow-hidden rounded-full border border-gray-200 text-xs">
                {(['public', 'private'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={vis === v}
                    disabled={isPending}
                    onClick={() => setVis(v)}
                    className={`px-3 py-1 ${vis === v ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                  >
                    {v === 'public' ? tx('public') : tx('private')}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 border-t border-gray-100 pt-2">
        <p className="mr-auto text-[11px] text-gray-400">{who}</p>
        {needOnePerson && <span className="text-[11px] text-amber-700">{tx('pickOnePerson')}</span>}
        {error && <span role="alert" className="text-[11px] text-red-600">{error}</span>}
        {onCancel && <button type="button" onClick={onCancel} className="text-xs text-gray-500 hover:text-gray-800">{tc('cancel')}</button>}
        <button
          type="button"
          onClick={save}
          disabled={isPending || !(dirty.names || dirty.dates || dirty.vis || dirty.people) || needOnePerson || names.trim() === ''}
          className="rounded-full bg-brand-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-brand-700 disabled:opacity-40"
        >
          {isPending ? tc('saving') : tx('saveChanges')}
        </button>
      </div>
    </div>
  )
}
