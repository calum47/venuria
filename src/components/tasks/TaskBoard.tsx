'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { initials } from '@/lib/guests'
import { useLocale, useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import { INTL_TAG, type Locale } from '@/i18n/config'
import { DateField } from '@/components/DateField'
import { formatDateNoWeekday, isIsoDate, todayIso } from '@/lib/projectDates'
import type { DbTeamCategory, DbTeamVendor } from '@/types/db'
import { TASK_STATUSES, dueState, sortTasks, type DbTaskUpdate, type TaskStatus, type TaskView } from '@/lib/tasks'
import { addTaskUpdate, createTask, deleteTask, listTaskUpdates, markTaskSeen, setTaskCategories, updateTask } from '@/lib/supabase/taskQueries'

const input = 'rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-brand-500 focus:outline-none'
const btn = 'rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50'
const btnPrimary = 'rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50'
const fieldLabel = 'mb-1 block text-[11px] font-medium uppercase tracking-wide text-gray-500'

const STATUS_DOT: Record<TaskStatus, string> = {
  new: 'bg-gray-400',
  updated: 'bg-brand-500',
  waiting_vendor: 'bg-amber-500',
  waiting_couple: 'bg-amber-300',
  done: 'bg-emerald-600',
}

type Group = 'status' | 'category' | 'vendor'

export type TaskBoardProps = {
  initialTasks: TaskView[]
  categories: DbTeamCategory[]
  vendors: DbTeamVendor[]
  /** The team's planners (assignee choices and names). */
  people: { id: string; name: string }[]
  me: { id: string; userId: string; role: 'manager' | 'lead' | 'member' }
  /** Open this task when the page loads (a link from the bell: ?task=…). */
  initialOpenId?: string | null
  /** Projects tasks can be added to (one = the project page; several = My Tasks with a picker). Empty = no adding. */
  projects: { id: string; title: string }[]
  /** Show the project name on each card and link to it (My Tasks). */
  showProject?: boolean
  /** Names of every project a shown task can belong to (defaults to `projects`). */
  projectNames?: { id: string; title: string }[]
}

export default function TaskBoard({ initialTasks, categories, vendors, people, me, projects, showProject = false, projectNames, initialOpenId = null }: TaskBoardProps) {
  const t = useTranslations('Tasks')
  const tip = useTranslations('Tips')
  const [tasks, setTasks] = useState<TaskView[]>(initialTasks)
  const [group, setGroup] = useState<Group>('status')
  const [openId, setOpenId] = useState<string | null>(initialOpenId)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lead = me.role === 'manager' || me.role === 'lead'

  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories])
  const vendorName = useMemo(() => new Map(vendors.map((v) => [v.id, v.name])), [vendors])
  const personName = useMemo(() => new Map(people.map((p) => [p.id, p.name])), [people])
  const projectTitle = useMemo(() => new Map((projectNames ?? projects).map((p) => [p.id, p.title])), [projectNames, projects])

  const columns = useMemo(() => {
    const sorted = sortTasks(tasks)
    if (group === 'status') {
      return TASK_STATUSES.map((s) => ({ key: s, title: t(`status_${s}`), dot: STATUS_DOT[s], tasks: sorted.filter((x) => x.status === s) }))
    }
    if (group === 'category') {
      const cols = categories
        .map((c) => ({ key: c.id, title: c.name, dot: 'bg-gray-300', tasks: sorted.filter((x) => x.categoryIds.includes(c.id)) }))
        .filter((c) => c.tasks.length > 0)
      const none = sorted.filter((x) => x.categoryIds.length === 0)
      return none.length > 0 ? [...cols, { key: 'none', title: t('noCategory'), dot: 'bg-gray-200', tasks: none }] : cols
    }
    const used = [...new Set(sorted.map((x) => x.vendor_id).filter((x): x is string => !!x))]
    const cols = used
      .map((id) => ({ key: id, title: vendorName.get(id) ?? '—', dot: 'bg-gray-300', tasks: sorted.filter((x) => x.vendor_id === id) }))
      .sort((a, b) => a.title.localeCompare(b.title))
    const none = sorted.filter((x) => !x.vendor_id)
    return none.length > 0 ? [...cols, { key: 'none', title: t('noVendor'), dot: 'bg-gray-200', tasks: none }] : cols
  }, [tasks, group, categories, vendorName, t])

  const replace = (task: TaskView) => setTasks((cur) => cur.map((x) => (x.id === task.id ? task : x)))
  const locale = useLocale() as Locale
  const today = todayIso()
  const noOwner = (task: TaskView) => !task.assignee_id || !personName.has(task.assignee_id)
  const openTask = tasks.find((x) => x.id === openId) ?? null
  const closePanel = () => {
    setOpenId(null)
    setAdding(false)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-gray-200 bg-white p-0.5" role="group" aria-label={t('groupBy')}>
          {(['status', 'category', 'vendor'] as Group[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroup(g)}
              aria-pressed={group === g}
              className={`rounded-full px-3 py-1 text-sm ${group === g ? 'bg-gray-900 text-white' : 'text-gray-600 hover:text-gray-900'}`}
            >
              {t(`by_${g}`)}
            </button>
          ))}
        </div>
        {projects.length > 0 && (
          <button type="button" onClick={() => { setOpenId(null); setAdding(true) }} className={btnPrimary}>{t('newTask')}</button>
        )}
      </div>

      {error && !openTask && !adding && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {tasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-12 text-center">
          <p className="text-sm text-gray-500">{t('empty')}</p>
          {projects.length > 0 && (
            <button type="button" onClick={() => setAdding(true)} className="mt-3 text-sm font-medium text-brand-700 hover:underline">{t('newTask')}</button>
          )}
        </div>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {columns.map((col) => (
            <section key={col.key} className="flex w-72 shrink-0 flex-col rounded-2xl bg-gray-100/70 p-2">
              <header className="flex items-center gap-2 px-1.5 pb-2 pt-1">
                <span className={`h-2 w-2 rounded-full ${col.dot}`} aria-hidden />
                <h3 className="flex-1 truncate text-[13px] font-medium text-gray-800">{col.title}</h3>
                {col.key === 'updated' && <InfoTip text={tip('tasksUpdated')} />}
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] tabular-nums text-gray-500">{col.tasks.length}</span>
              </header>
              <ul className="space-y-2">
                {col.tasks.map((task) => {
                  const due = task.due_date ? dueState(task, today) : null
                  const owner = task.assignee_id ? personName.get(task.assignee_id) : undefined
                  const done = task.status === 'done'
                  return (
                    <li key={task.id}>
                      <button
                        type="button"
                        onClick={() => { setAdding(false); setOpenId(task.id) }}
                        aria-haspopup="dialog"
                        className={`w-full space-y-2 rounded-xl border bg-white p-3 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition hover:border-brand-200 hover:shadow-sm ${openId === task.id ? 'border-brand-400 ring-2 ring-brand-100' : 'border-gray-200/80'}`}
                      >
                        {showProject && projectTitle.get(task.project_id) && (
                          <span className="block truncate text-[11px] font-medium text-brand-700">{projectTitle.get(task.project_id)}</span>
                        )}
                        <span className={`block text-sm leading-snug ${done ? 'text-gray-400 line-through decoration-gray-300' : 'text-gray-900'}`}>{task.title}</span>
                        {task.categoryIds.length > 0 && (
                          <span className="flex flex-wrap gap-1">
                            {task.categoryIds.map((c) => (
                              <span key={c} className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-600">{categoryName.get(c) ?? '—'}</span>
                            ))}
                          </span>
                        )}
                        <span className="flex items-center gap-1.5 text-[11px] text-gray-500">
                          {group !== 'status' && (
                            <span className="flex items-center gap-1">
                              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[task.status]}`} aria-hidden />
                              {t(`status_${task.status}`)}
                            </span>
                          )}
                          {task.vendor_id && vendorName.get(task.vendor_id) && <span className="min-w-0 truncate">{vendorName.get(task.vendor_id)}</span>}
                          <span className="flex-1" />
                          {due && !done && (
                            <span className={`shrink-0 rounded-full px-1.5 py-0.5 ${due === 'overdue' ? 'bg-red-50 text-red-700' : due === 'today' ? 'bg-amber-50 text-amber-800' : 'text-gray-500'}`}>
                              {due === 'overdue' ? t('overdue') : due === 'today' ? t('dueToday') : formatDateNoWeekday(task.due_date!, locale)}
                            </span>
                          )}
                          {lead &&
                            (noOwner(task) ? (
                              <span className="shrink-0 rounded-full bg-red-50 px-1.5 py-0.5 text-red-700">{t('needsOwner')}</span>
                            ) : (
                              <span title={owner} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-medium text-brand-700">{initials(owner ?? '')}</span>
                            ))}
                        </span>
                      </button>
                    </li>
                  )
                })}
                {col.tasks.length === 0 && <li className="rounded-xl border border-dashed border-gray-300 px-3 py-4 text-center text-xs text-gray-400">{t('columnEmpty')}</li>}
              </ul>
            </section>
          ))}
        </div>
      )}

      {(openTask || adding) && (
        <SidePanel title={adding ? t('newTaskTitle') : t('taskTitle')} onClose={closePanel} closeLabel={t('close')}>
          {error && <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {adding ? (
            <NewTaskForm
              projects={projects}
              people={lead ? people : people.filter((p) => p.id === me.id)}
              me={me}
              categories={categories}
              vendors={vendors}
              onCancel={() => setAdding(false)}
              onCreated={(task) => {
                setTasks((cur) => [task, ...cur])
                setAdding(false)
                setOpenId(task.id)
              }}
              setError={setError}
            />
          ) : (
            openTask && (
              <TaskDetail
                key={openTask.id}
                task={openTask}
                lead={lead}
                me={me}
                people={people}
                categories={categories}
                vendors={vendors}
                projectLabel={showProject ? projectTitle.get(openTask.project_id) ?? null : null}
                projectHref={showProject ? `/planner/projects/${openTask.project_id}/tasks` : null}
                onChange={replace}
                onDeleted={() => {
                  setTasks((cur) => cur.filter((x) => x.id !== openTask.id))
                  setOpenId(null)
                }}
                setError={setError}
              />
            )
          )}
        </SidePanel>
      )}
    </div>
  )
}

/** Slides in from the right; covers the screen on phones. Esc or the backdrop closes it. */
function SidePanel({ title, onClose, closeLabel, children }: { title: string; onClose: () => void; closeLabel: string; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label={closeLabel} onClick={onClose} className="absolute inset-0 cursor-default bg-gray-900/20" />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-lg 3xl:max-w-2xl flex-col bg-white shadow-xl motion-safe:animate-[slideIn_.18s_ease-out]">
        <header className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
          <h2 className="text-lg text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="rounded-lg px-2 py-1 text-lg leading-none text-gray-400 hover:bg-gray-100 hover:text-gray-700">×</button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </aside>
    </div>
  )
}

function CategoryChecks({ categories, value, onChange }: { categories: DbTeamCategory[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {categories.map((c) => {
        const on = value.includes(c.id)
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])}
            className={`rounded-full border px-2.5 py-0.5 text-xs ${on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'}`}
          >
            {c.name}
          </button>
        )
      })}
    </div>
  )
}

function NewTaskForm({
  projects,
  people,
  me,
  categories,
  vendors,
  onCancel,
  onCreated,
  setError,
}: {
  projects: { id: string; title: string }[]
  people: { id: string; name: string }[]
  me: { id: string }
  categories: DbTeamCategory[]
  vendors: DbTeamVendor[]
  onCancel: () => void
  onCreated: (t: TaskView) => void
  setError: (m: string | null) => void
}) {
  const t = useTranslations('Tasks')
  const [projectId, setProjectId] = useState(projects.length === 1 ? projects[0].id : '')
  const [title, setTitle] = useState('')
  const [assigneeId, setAssigneeId] = useState(me.id)
  const [vendorId, setVendorId] = useState('')
  const [categoryIds, setCategoryIds] = useState<string[]>([])
  const [dueDate, setDueDate] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !projectId) return setError(t('needTitleProject'))
    if (dueDate && !isIsoDate(dueDate)) return setError(t('dueInvalid'))
    setError(null)
    setBusy(true)
    try {
      onCreated(await createTask(projectId, { title, assigneeId, vendorId: vendorId || null, categoryIds, dueDate: dueDate || null }))
    } catch (err) {
      setError(errText(err, t('somethingWrong')))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <textarea value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} rows={2} placeholder={t('titlePlaceholder')} aria-label={t('title')} className="w-full resize-none border-0 border-b border-gray-200 bg-transparent px-0 pb-2 font-serif text-2xl text-gray-900 placeholder:text-gray-300 focus:border-brand-500 focus:outline-none focus:ring-0" autoFocus />
      <div className="grid gap-4 sm:grid-cols-2">
        {projects.length > 1 && (
          <label className="block sm:col-span-2">
            <span className={fieldLabel}>{t('project')}</span>
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className={`${input} w-full`}>
              <option value="">{t('chooseProject')}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <span className={fieldLabel}>{t('assignee')}</span>
          <select value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)} disabled={people.length <= 1} className={`${input} w-full`}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={fieldLabel}>{t('vendor')}</span>
          <select value={vendorId} onChange={(e) => setVendorId(e.target.value)} className={`${input} w-full`}>
            <option value="">{t('noVendor')}</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </label>
        <div>
          <span className={fieldLabel}>{t('dueOptional')}</span>
          <DateField value={dueDate} onChange={setDueDate} className={`${input} w-full`} />
        </div>
      </div>
      <div>
        <span className={fieldLabel}>{t('categories')}</span>
        <CategoryChecks categories={categories} value={categoryIds} onChange={setCategoryIds} />
      </div>
      <div className="flex gap-2 border-t border-gray-100 pt-4">
        <button type="submit" disabled={busy} className={btnPrimary}>{t('addTask')}</button>
        <button type="button" onClick={onCancel} disabled={busy} className={btn + ' !py-1.5 !text-sm'}>{t('cancel')}</button>
      </div>
    </form>
  )
}

function TaskDetail({
  task,
  lead,
  me,
  people,
  categories,
  vendors,
  projectLabel,
  projectHref,
  onChange,
  onDeleted,
  setError,
}: {
  task: TaskView
  lead: boolean
  me: { id: string; userId: string }
  people: { id: string; name: string }[]
  categories: DbTeamCategory[]
  vendors: DbTeamVendor[]
  projectLabel: string | null
  projectHref: string | null
  onChange: (t: TaskView) => void
  onDeleted: () => void
  setError: (m: string | null) => void
}) {
  const t = useTranslations('Tasks')
  const locale = useLocale() as Locale
  const [busy, setBusy] = useState(false)
  const [title, setTitle] = useState(task.title)
  const [updates, setUpdates] = useState<DbTaskUpdate[] | null>(null)
  const [note, setNote] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const canDelete = lead || (task.assignee_id === me.id && task.created_by === me.id)

  useEffect(() => {
    void markTaskSeen(task.id, me.userId)
  }, [task.id, me.userId])

  useEffect(() => {
    let live = true
    listTaskUpdates(task.id).then(
      (list) => live && setUpdates(list),
      (e) => {
        if (!live) return
        setUpdates([])
        setError(errText(e, t('somethingWrong')))
      },
    )
    return () => {
      live = false
    }
  }, [task.id, setError, t])

  const guard = async (fn: () => Promise<void>) => {
    setError(null)
    setBusy(true)
    try {
      await fn()
    } catch (e) {
      setError(errText(e, t('somethingWrong')))
    } finally {
      setBusy(false)
    }
  }

  const when = (iso: string) => new Date(iso).toLocaleString(INTL_TAG[locale], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

  const [due, setDue] = useState(task.due_date ?? '')
  const creator = people.find((p) => p.id === task.created_by)?.name
  const saveTitle = () => {
    const next = title.trim()
    if (!next) return setTitle(task.title)
    if (next !== task.title) void guard(async () => onChange(await updateTask(task.id, { title: next })))
  }

  return (
    <div className="space-y-6 text-sm">
      <div className="space-y-1">
        {projectLabel && <p className="text-xs font-medium text-brand-700">{projectLabel}</p>}
        <textarea
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              e.currentTarget.blur()
            }
          }}
          rows={2}
          maxLength={200}
          aria-label={t('title')}
          className="w-full resize-none border-0 border-b border-transparent bg-transparent px-0 pb-1 font-serif text-2xl leading-snug text-gray-900 hover:border-gray-200 focus:border-brand-500 focus:outline-none focus:ring-0"
        />
        <p className="text-[11px] text-gray-500">
          {t('createdOn', { date: formatDateNoWeekday(task.created_at.slice(0, 10), locale) })}
          {creator ? ` · ${t('createdBy', { name: creator })}` : ''}
        </p>
      </div>

      <div>
        <span className={fieldLabel}>{t('status')}</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('status')}>
          {TASK_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              aria-pressed={task.status === s}
              onClick={() => task.status !== s && guard(async () => onChange(await updateTask(task.id, { status: s })))}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs disabled:opacity-60 ${task.status === s ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[s]}`} aria-hidden />
              {t(`status_${s}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {lead && (
          <label className="block">
            <span className={fieldLabel}>{t('assignee')}</span>
            <select value={task.assignee_id && people.some((p) => p.id === task.assignee_id) ? task.assignee_id : ''} disabled={busy} onChange={(e) => e.target.value && guard(async () => onChange(await updateTask(task.id, { assignee_id: e.target.value })))} className={`${input} w-full`}>
              {!(task.assignee_id && people.some((p) => p.id === task.assignee_id)) && <option value="">{t('chooseOwner')}</option>}
              {people.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <span className={fieldLabel}>{t('vendor')}</span>
          <select value={task.vendor_id ?? ''} disabled={busy} onChange={(e) => guard(async () => onChange(await updateTask(task.id, { vendor_id: e.target.value || null })))} className={`${input} w-full`}>
            <option value="">{t('noVendor')}</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
        </label>
        <div className={lead ? 'sm:col-span-2' : ''}>
          <span className={fieldLabel}>{t('dueOptional')}</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-40"><DateField value={due} onChange={setDue} className={`${input} w-full`} /></span>
            {due !== (task.due_date ?? '') && (due === '' || isIsoDate(due)) && (
              <button type="button" disabled={busy} onClick={() => guard(async () => onChange(await updateTask(task.id, { due_date: due || null })))} className={btn}>{t('save')}</button>
            )}
            {task.due_date && (
              <button type="button" disabled={busy} onClick={() => { setDue(''); void guard(async () => onChange(await updateTask(task.id, { due_date: null }))) }} className="text-xs text-gray-500 hover:text-gray-900">{t('clearDue')}</button>
            )}
          </div>
        </div>
      </div>

      <div>
        <span className={fieldLabel}>{t('categories')}</span>
        <CategoryChecks
          categories={categories}
          value={task.categoryIds}
          onChange={(next) =>
            guard(async () => {
              await setTaskCategories(task.id, task.categoryIds, next)
              onChange({ ...task, categoryIds: next })
            })
          }
        />
      </div>

      <section className="space-y-3 border-t border-gray-100 pt-5">
        <h3 className="text-[11px] font-medium uppercase tracking-wide text-gray-500">{t('updates')}</h3>
        {updates === null ? (
          <p className="text-xs text-gray-400">{t('loading')}</p>
        ) : updates.length === 0 ? (
          <p className="text-xs text-gray-400">{t('noUpdates')}</p>
        ) : (
          <ol className="space-y-3">
            {updates.map((u) => (
              <li key={u.id} className="flex gap-2.5">
                <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[10px] font-medium text-brand-700">{initials(u.author_name ?? '')}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] text-gray-500"><span className="font-medium text-gray-800">{u.author_name}</span> · {when(u.created_at)}</p>
                  <p className="mt-0.5 whitespace-pre-line rounded-lg rounded-tl-none bg-gray-50 px-3 py-2 text-sm text-gray-800">{u.body}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!note.trim()) return
            void guard(async () => {
              const added = await addTaskUpdate(task.id, note)
              setUpdates((cur) => [...(cur ?? []), added])
              setNote('')
              // The database moves the task to Updated when someone other than the assignee writes (migration 082).
              if (added.author_id !== task.assignee_id && task.status !== 'updated') {
                onChange({ ...task, status: 'updated', updated_at: added.created_at })
              }
            })
          }}
        >
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={2000} placeholder={t('updatePlaceholder')} aria-label={t('addUpdate')} className={`${input} w-full`} />
          <div className="flex justify-end">
            <button type="submit" disabled={busy || !note.trim()} className={btnPrimary + ' !py-1 !text-xs'}>{t('addUpdate')}</button>
          </div>
        </form>
      </section>

      <div className="flex items-center gap-2 border-t border-gray-100 pt-4">
        {projectHref && <Link href={projectHref} className="text-xs text-brand-700 hover:underline">{t('openProject')}</Link>}
        <span className="flex-1" />
        {canDelete &&
          (confirmDelete ? (
            <>
              <button type="button" disabled={busy} onClick={() => guard(async () => { await deleteTask(task.id); onDeleted() })} className="rounded-lg bg-red-600 px-2 py-1 text-xs text-white hover:bg-red-700">{t('delete')}</button>
              <button type="button" onClick={() => setConfirmDelete(false)} className={btn}>{t('keep')}</button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className="text-xs text-gray-400 hover:text-red-600">{t('delete')}</button>
          ))}
      </div>
    </div>
  )
}

function errText(e: unknown, fallback: string): string {
  const m = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : ''
  return m || fallback
}
