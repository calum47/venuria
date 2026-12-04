'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useLocale } from 'next-intl'
import type { Locale } from '@/i18n/config'
import ProjectDetailsForm from './ProjectDetailsForm'
import { projectTitle } from '@/lib/projectTitle'
import { countdownLabel, daysUntil, formatDate } from '@/lib/projectDates'
import { formatMoney } from '@/lib/payments'
import { useTranslations } from 'next-intl'

/** Numbers shown under a project. null = not visible to this planner (payments on a view-only project) or not counted. */
export type ProjectStats = {
  guests: number | null
  attending: number
  toReview: number
  openTasks: number
  overdue: number | null
  nextPayment: { date: string; amount: number } | null
}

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
  stats?: ProjectStats
}

type Props = {
  project: ProjectRowData
  meId: string
  canAssign: boolean       // manager or lead
  canToggleVisibility: boolean
  teammates: { id: string; name: string }[]
  /** Team of more than one: show who a project is assigned to. */
  showPeople: boolean
  /** 'card' = a tile with a big countdown (My projects); 'row' = a slim list row (Home, team list). */
  variant?: 'row' | 'card'
  /** Money in the team's currency, for the next payment chip. */
  currency?: string
}

export default function ProjectRow({ project, meId, canAssign, canToggleVisibility, teammates, showPeople, variant = 'row', currency = 'EUR' }: Props) {
  const to = useTranslations('Overview')
  const tc = useTranslations('Common')
  const tx = useTranslations('Planner')
  const locale = useLocale() as Locale
  const tdates = useTranslations('Dates')
  const [editing, setEditing] = useState(false)
  const isPast = project.event_date ? daysUntil(project.event_date) < 0 : false
  const dueSoon = project.due_by ? daysUntil(project.due_by) <= 3 && daysUntil(project.due_by) >= 0 : false
  const dueOverdue = project.due_by && !isPast ? daysUntil(project.due_by) < 0 : false

  const openEditor = () => setEditing(true)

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

  const st = project.stats
  const shortDate = (iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(new Date(`${iso}T12:00:00`))
  // Each chip opens the section it is about (they sit above the card's whole-card link).
  const chip = 'relative z-10 rounded-full px-2 py-0.5 text-[11px] hover:ring-1 hover:ring-brand-200'
  const base = `/planner/projects/${project.id}`
  const chips: React.ReactNode[] = []
  if (st) {
    if (st.guests) chips.push(<Link key="g" href={`${base}/guests`} className={`${chip} bg-gray-100 text-gray-600`}>{to('chipConfirmed', { yes: st.attending, total: st.guests })}</Link>)
    if (st.openTasks > 0) chips.push(<Link key="t" href={`${base}/tasks`} className={`${chip} bg-gray-100 text-gray-600`}>{to('chipTasks', { count: st.openTasks })}</Link>)
    if (st.overdue) chips.push(<Link key="o" href={`${base}/payments`} className={`${chip} bg-red-50 text-red-700`}>{to('chipOverdue', { count: st.overdue })}</Link>)
    else if (st.nextPayment) chips.push(<Link key="p" href={`${base}/payments`} className={`${chip} bg-gray-100 text-gray-600`}>{to('chipNextPayment', { date: shortDate(st.nextPayment.date), amount: formatMoney(st.nextPayment.amount, currency, locale) })}</Link>)
    if (st.toReview > 0) chips.push(<Link key="r" href={`${base}/guests`} className={`${chip} bg-amber-50 text-amber-700`}>{to('chipToReview', { count: st.toReview })}</Link>)
  }
  const card = variant === 'card'
  const days = project.event_date ? daysUntil(project.event_date) : null

  return (
    <li className={`relative text-sm transition-colors ${card ? 'rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm hover:border-gray-300 hover:shadow-md' : 'px-4 py-3 hover:bg-gray-50/70'} ${isPast ? 'opacity-50' : ''}`}>
      <div className="flex items-start gap-3">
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
          {card && st?.guests ? (
            <div className="mt-3" aria-hidden>
              <div className="h-1.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, Math.round((st.attending / st.guests) * 100))}%` }} /></div>
            </div>
          ) : null}
          {chips.length > 0 && <div className={`flex flex-wrap gap-1.5 ${card ? 'mt-2.5' : 'mt-1.5'}`}>{chips}</div>}
        </div>
        {days === 0 && (
          <Link href={`${base}/live`} className="relative z-10 shrink-0 self-center rounded-full bg-brand-600 px-3 py-1 text-xs font-medium text-white hover:bg-brand-700">{to('openLiveDay')}</Link>
        )}
        {card && days !== null && days > 0 && (
          <div className="shrink-0 text-right leading-none">
            <span className="block text-3xl font-semibold leading-none tracking-tight tabular-nums text-gray-900">{days}</span>
            <span className="mt-1 block text-[11px] text-gray-500">{to('daysToGo')}</span>
          </div>
        )}
        {!viewOnly && (
          <button onClick={() => (editing ? setEditing(false) : openEditor())} className="relative z-10 rounded-md px-1.5 py-0.5 text-xs text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            {editing ? tc('close') : tc('edit')}
          </button>
        )}
        <span aria-hidden className="text-lg leading-none text-gray-300">›</span>
      </div>

      {editing && !viewOnly && (
        <ProjectDetailsForm
          project={project}
          meId={meId}
          canAssign={canAssign}
          canToggleVisibility={canToggleVisibility}
          teammates={teammates}
          className="relative z-10 mt-3"
          onCancel={() => setEditing(false)}
          onSaved={() => setEditing(false)}
        />
      )}
    </li>
  )
}
