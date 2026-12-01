'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useLocale } from 'next-intl'
import type { Locale } from '@/i18n/config'
import { updateProjectDates, updateProjectCoupleNames, setProjectAssignees, setProjectVisibility } from './actions'
import { projectTitle } from '@/lib/projectTitle'
import { countdownLabel, daysUntil, formatDate, suggestDueBy } from '@/lib/projectDates'
import { useTranslations } from 'next-intl'

export type ProjectRowData = {
  id: string
  status: string
  event_date: string | null
  due_by: string | null
  venueName: string
  coupleNames: string | null
  creatorId: string
  creatorName: string
  assignees: { id: string; name: string }[]
  visibility: 'private' | 'public'
  /** 'view' = a Public project the viewer is not assigned to (Member): look only. */
  access: 'edit' | 'view'
}

type Props = {
  project: ProjectRowData
  meId: string
  canAssign: boolean       // manager or lead
  canToggleVisibility: boolean
  teammates: { id: string; name: string }[]
  /** Team of more than one: show who a project is assigned to. */
  showPeople: boolean
}

export default function ProjectRow({ project, meId, canAssign, canToggleVisibility, teammates, showPeople }: Props) {
  const tc = useTranslations('Common')
  const tx = useTranslations('Planner')
  const locale = useLocale() as Locale
  const tdates = useTranslations('Dates')
  const [editing, setEditing] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const [names, setNames] = useState(project.coupleNames ?? '')
  const [eventDate, setEventDate] = useState(project.event_date ?? '')
  const [dueBy, setDueBy] = useState(project.due_by ?? '')
  const [picked, setPicked] = useState<string[]>(project.assignees.map((a) => a.id))
  const [vis, setVis] = useState<'private' | 'public'>(project.visibility)

  const isPast = project.event_date ? daysUntil(project.event_date) < 0 : false
  const dueSoon = project.due_by ? daysUntil(project.due_by) <= 3 && daysUntil(project.due_by) >= 0 : false
  const dueOverdue = project.due_by && !isPast ? daysUntil(project.due_by) < 0 : false

  // Open the editor on what is stored now, so it never shows a stale draft.
  const openEditor = () => {
    setNames(project.coupleNames ?? '')
    setEventDate(project.event_date ?? '')
    setDueBy(project.due_by ?? '')
    setPicked(project.assignees.map((a) => a.id))
    setVis(project.visibility)
    setError(null)
    setEditing(true)
  }

  const currentIds = project.assignees.map((a) => a.id)
  const dirty = {
    names: names.trim() !== (project.coupleNames ?? '').trim(),
    dates: eventDate !== (project.event_date ?? '') || dueBy !== (project.due_by ?? ''),
    vis: canToggleVisibility && vis !== project.visibility,
    people: canAssign && (picked.length !== currentIds.length || picked.some((id) => !currentIds.includes(id))),
  }
  const needOnePerson = canAssign && picked.length === 0

  // One Save for the whole panel: each changed part goes through the same server action as before.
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
      setEditing(false)
      router.refresh()
    })
  }

  const fieldClass = 'rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900'

  const who = tx('createdByName', { name: project.creatorId === meId ? tx('nameYou', { name: project.creatorName }) : project.creatorName })
  const assignee =
    project.assignees.length === 0
      ? null
      : tx('assignedTo', { names: project.assignees.map((a) => (a.id === meId ? tx('nameYou', { name: a.name }) : a.name)).join(', ') })
  const viewOnly = project.access === 'view'

  const meta: React.ReactNode[] = []
  if (project.coupleNames?.trim()) meta.push(<span key="v">{project.venueName}</span>)
  meta.push(
    project.event_date ? (
      <span key="d">
        {formatDate(project.event_date, locale)}
        <span className={isPast ? 'text-gray-400' : 'font-medium text-gray-800'}> · {countdownLabel(project.event_date, tdates)}</span>
      </span>
    ) : (
      <span key="d" className="text-amber-600">{tx('noEventDateSet')}</span>
    ),
  )
  if (project.due_by && !isPast && (dueOverdue || dueSoon)) {
    meta.push(
      <span key="b" className={dueOverdue ? 'text-red-600' : 'text-amber-600'}>
        {tc('dueBy')} {formatDate(project.due_by, locale)}
        {dueOverdue ? ` — ${tx('overdueSuffix')}` : ` — ${countdownLabel(project.due_by, tdates).toLowerCase()}`}
      </span>,
    )
  }
  if (showPeople && assignee) meta.push(<span key="a" className="text-gray-400">{assignee}</span>)

  return (
    <li className={`relative px-4 py-3 text-sm transition-colors hover:bg-gray-50/70 ${isPast ? 'opacity-50' : ''}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <Link href={`/planner/projects/${project.id}`} className="font-serif text-lg font-semibold text-gray-900 after:absolute after:inset-0">
              {projectTitle(project.coupleNames, project.venueName)}
            </Link>
            {project.status !== 'in_progress' && (
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500">{tx(`statuses.${project.status as 'in_progress'}`)}</span>
            )}
            {viewOnly && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] uppercase tracking-wide text-amber-800">{tx('viewOnly')}</span>
            )}
            {project.visibility === 'private' && (
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] uppercase tracking-wide text-gray-500">{tx('private')}</span>
            )}
          </div>
          <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs text-gray-500">
            {meta.map((m, i) => (
              <span key={i}>{i > 0 && <span className="mr-1.5 text-gray-300">·</span>}{m}</span>
            ))}
          </p>
        </div>
        {!viewOnly && (
          <button onClick={() => (editing ? setEditing(false) : openEditor())} className="relative z-10 rounded-md px-1.5 py-0.5 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            {editing ? tc('close') : tc('edit')}
          </button>
        )}
        <span aria-hidden className="text-lg leading-none text-gray-300">›</span>
      </div>

      {editing && !viewOnly && (
        <div className="relative z-10 mt-3 space-y-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3">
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
            <button type="button" onClick={() => setEditing(false)} className="text-xs text-gray-500 hover:text-gray-800">{tc('cancel')}</button>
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
      )}
    </li>
  )
}
