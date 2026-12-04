'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { supabase } from '@/lib/supabase/client'
import type { Tr } from '@/i18n/types'
import { GUIDE_META_KEY, readGuideState, type GuideRole, type GuideRoleState, type GuideStep } from '@/lib/gettingStarted'

type Props = {
  role: GuideRole
  steps: GuideStep[]
  initial: GuideRoleState
  /** First name for the welcome line; omitted for the couple (their names are already the page title). */
  name?: string | null
}

/** Merges this role's state into the account's metadata, keeping the other roles' guides as they are. */
async function save(role: GuideRole, patch: GuideRoleState) {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const all = readGuideState(user.user_metadata)
  const { error } = await supabase.auth.updateUser({ data: { [GUIDE_META_KEY]: { ...all, [role]: { ...all[role], ...patch } } } })
  if (error) console.error('Getting started: could not save state:', error)
}

/**
 * The "Getting started" card on a role's home page. Steps and their done state come from the server
 * (lib/gettingStartedServer.ts); this only shows them and remembers fold, hide and opened links.
 * Copy keys: GettingStarted.<role>.<step>.title / .body.
 */
export default function GettingStarted({ role, steps, initial, name }: Props) {
  const t = useTranslations('GettingStarted')
  // Step copy is looked up by role and step key at runtime; check:messages keeps en/es in step.
  const tr = t as unknown as Tr
  const [hidden, setHidden] = useState(!!initial.hidden)
  const [collapsed, setCollapsed] = useState(!!initial.collapsed)
  const [opened, setOpened] = useState<string[]>(initial.opened ?? [])
  // Remember every step the data shows as done, so it stays ticked if that data is removed later.
  const everDone = [...new Set([...(initial.done ?? []), ...steps.filter((s) => s.done).map((s) => s.key)])]
  const everDoneKey = everDone.join(',')
  const lastSaved = useRef((initial.done ?? []).join(','))
  useEffect(() => {
    if (everDoneKey === lastSaved.current) return
    lastSaved.current = everDoneKey
    save(role, { done: everDoneKey.split(',') }).catch(() => {})
  }, [everDoneKey, role])

  if (hidden || steps.length === 0) return null

  const isDone = (s: GuideStep) => s.done || everDone.includes(s.key) || (!!s.doneOnOpen && opened.includes(s.key))
  const doneCount = steps.filter(isDone).length
  const total = steps.length
  const allDone = doneCount === total
  const next = steps.find((s) => !isDone(s) && s.href)
  const first = name?.trim().split(/\s+/)[0]
  const stepTitle = (s: GuideStep) => tr(`${role}.${s.key}.title`)

  const hide = () => { setHidden(true); save(role, { hidden: true }).catch(() => {}) }
  const fold = (v: boolean) => { setCollapsed(v); save(role, { collapsed: v }).catch(() => {}) }
  const markOpened = (s: GuideStep) => {
    if (!s.doneOnOpen || opened.includes(s.key)) return
    const list = [...opened, s.key]
    setOpened(list)
    save(role, { opened: list }).catch(() => {})
  }

  const heading = allDone ? t('allSet') : doneCount === 0 ? (first ? t('welcomeName', { name: first }) : t(`${role}.welcome`)) : t('title')
  const pct = Math.round((doneCount / total) * 100)

  if (collapsed) {
    return (
      <section aria-label={t('title')} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-brand-100 bg-white px-4 py-2.5 shadow-sm sm:px-5">
        <Ring pct={pct} />
        <span className="text-sm font-medium text-gray-900">{t('title')}</span>
        <span className="text-xs text-gray-500">{t('progress', { done: doneCount, total })}</span>
        {next && (
          <StepLink step={next} onOpen={markOpened} className="text-xs text-brand-700 hover:underline">
            {t('nextStep', { step: stepTitle(next) })} →
          </StepLink>
        )}
        <span className="ml-auto flex items-center gap-1">
          <button type="button" onClick={() => fold(false)} className="rounded-full px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-100">{t('show')}</button>
        </span>
      </section>
    )
  }

  return (
    <section aria-label={t('title')} className="overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-b from-brand-50/70 to-white shadow-sm">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 pt-4 sm:px-6 sm:pt-5">
        <div className="min-w-[16rem] flex-1">
          {heading !== t('title') && <p className="text-[11px] uppercase tracking-[0.22em] text-brand-700">{t('eyebrow')}</p>}
          <h2 className="mt-1 font-serif text-2xl font-semibold text-gray-900">{heading}</h2>
          <p className="mt-0.5 text-sm text-gray-500">{allDone ? t('allSetBody') : t(`${role}.intro`)}</p>
        </div>
        <div className="-ml-2.5 flex items-center gap-1 sm:ml-0">
          <span className="ml-2.5 mr-2 text-xs sm:ml-0 tabular-nums text-gray-500">{t('progress', { done: doneCount, total })}</span>
          {!allDone && (
            <button type="button" onClick={() => fold(true)} className="rounded-full px-2.5 py-1 text-xs text-gray-600 hover:bg-white">{t('fold')}</button>
          )}
          <button type="button" onClick={hide} className={allDone ? 'rounded-full bg-brand-600 px-3 py-1 text-xs text-white hover:bg-brand-700' : 'rounded-full px-2.5 py-1 text-xs text-gray-600 hover:bg-white'}>
            {allDone ? t('close') : t('hide')}
          </button>
        </div>
      </div>

      <div className="mx-4 mt-3 h-1 overflow-hidden rounded-full bg-brand-100 sm:mx-6" aria-hidden>
        <div className="h-full rounded-full bg-brand-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>

      <ol className={`grid gap-2 p-4 sm:grid-cols-2 sm:px-6 sm:pb-5 ${total === 4 || total === 7 || total === 8 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        {steps.map((s, i) => {
          const done = isDone(s)
          const isNext = next?.key === s.key
          const tile = `group flex h-full gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
            done
              ? 'border-transparent bg-white/60'
              : isNext
                ? 'border-brand-300 bg-white shadow-sm hover:border-brand-400'
                : s.href
                  ? 'border-gray-200 bg-white hover:border-brand-200'
                  : 'border-dashed border-gray-200 bg-white/60'
          }`
          const content = (
            <>
              <span
                aria-hidden
                className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                  done ? 'bg-brand-500 text-white' : isNext ? 'border border-brand-400 text-brand-700' : 'border border-gray-300 text-gray-400'
                }`}
              >
                {done ? '✓' : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-medium ${done ? 'text-gray-400 line-through decoration-brand-200' : 'text-gray-900'}`}>
                  {stepTitle(s)}
                  <span className="sr-only">{done ? ` — ${t('done')}` : ''}</span>
                </span>
                <span className={`mt-0.5 block text-xs leading-snug ${done ? 'text-gray-400' : 'text-gray-500'}`}>
                  {tr(`${role}.${s.key}.body`)}
                </span>
                {isNext && <span className="mt-1.5 inline-block text-xs font-medium text-brand-700 group-hover:underline">{t('start')} →</span>}
              </span>
            </>
          )
          return (
            <li key={s.key}>
              {s.href ? (
                <StepLink step={s} onOpen={markOpened} className={tile}>{content}</StepLink>
              ) : (
                <div className={tile} aria-disabled>{content}</div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

/** In-page anchors scroll; everything else is a client-side navigation. Either way the open is recorded first. */
function StepLink({ step, onOpen, className, children }: { step: GuideStep; onOpen: (s: GuideStep) => void; className: string; children: React.ReactNode }) {
  const href = step.href!
  if (href.startsWith('#')) {
    return <a href={href} onClick={() => onOpen(step)} className={className}>{children}</a>
  }
  return <Link href={href} onClick={() => onOpen(step)} className={className}>{children}</Link>
}

/** Small progress ring for the folded bar. */
function Ring({ pct }: { pct: number }) {
  const r = 8
  const c = 2 * Math.PI * r
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden className="-rotate-90">
      <circle cx="10" cy="10" r={r} fill="none" strokeWidth="2.5" className="stroke-brand-100" />
      <circle cx="10" cy="10" r={r} fill="none" strokeWidth="2.5" strokeLinecap="round" className="stroke-brand-500" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
    </svg>
  )
}
