'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { clockLabel, scheduleProgress } from '@/lib/dayOf'

export type DayScheduleItem = { id: string; start: number; end: number; title: string; moved: number; teamOnly?: boolean }

type Labels = { now: string; next: string; done: string; newTime: string }

/**
 * The day's schedule with the current item highlighted. When an item ends while the page is open its line is struck
 * through left to right, then it shrinks and fades, then the next line grows and lights up. Items already over when the
 * page opens are shown struck through without the animation. Respects "reduce motion".
 */
export default function DaySchedule({
  items,
  nowMin,
  labels,
  controls,
  dense = false,
}: {
  items: DayScheduleItem[]
  /** Minutes into the shown day; null = no progress (another day, or before it starts). */
  nowMin: number | null
  labels: Labels
  /** Planner buttons under an item. */
  controls?: (item: DayScheduleItem, state: { current: boolean; running: boolean; done: boolean }) => ReactNode
  dense?: boolean
}) {
  // First paint without transitions, so a page opened at 18:00 does not replay the whole afternoon.
  const [animate, setAnimate] = useState(false)
  useEffect(() => {
    let b = 0
    const a = requestAnimationFrame(() => {
      b = requestAnimationFrame(() => setAnimate(true))
    })
    return () => {
      cancelAnimationFrame(a)
      cancelAnimationFrame(b)
    }
  }, [])

  const progress = scheduleProgress(
    items.filter((i) => !i.teamOnly).map((i) => ({ id: i.id, start_min: i.start, end_min: i.end })),
    nowMin,
  )
  const t = (cls: string) => (animate ? cls : 'transition-none')

  return (
    <ol className={dense ? 'space-y-1' : 'space-y-1.5'}>
      {items.map((item) => {
        const done = progress.done.has(item.id)
        const current = progress.currentId === item.id
        const running = current && progress.running
        return (
          <li key={item.id} aria-current={current ? 'step' : undefined}>
            <div
              className={[
                'origin-left rounded-xl px-3 motion-reduce:transition-none',
                dense ? 'py-1.5' : 'py-2.5',
                t('transition-[transform,opacity,background-color,box-shadow] duration-500 ease-out'),
                item.teamOnly ? 'opacity-60' : '',
                done ? `scale-[0.95] opacity-50 ${animate ? 'delay-500' : ''}` : '',
                current ? `scale-[1.035] bg-brand-50 shadow-sm ring-1 ring-brand-200 ${animate ? 'delay-700' : ''}` : '',
              ].join(' ')}
            >
              <div className="flex items-baseline gap-3 text-left">
                <span className={`w-12 shrink-0 tabular-nums ${item.moved !== 0 ? 'font-medium text-brand-700' : 'text-gray-500'} ${current ? 'text-base' : 'text-sm'}`}>
                  {clockLabel(item.start)}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={[
                      'bg-no-repeat motion-reduce:transition-none',
                      t('transition-[background-size,font-size,color] duration-700 ease-out'),
                      current ? `text-xl font-medium text-gray-900 ${animate ? 'delay-500' : ''}` : done ? 'text-base text-gray-500' : 'text-base text-gray-800',
                    ].join(' ')}
                    style={{
                      backgroundImage: 'linear-gradient(currentColor, currentColor)',
                      backgroundPosition: '0 58%',
                      backgroundSize: done ? '100% 1.5px' : '0% 1.5px',
                    }}
                  >
                    {item.title}
                  </span>
                  {done && <span className="sr-only"> · {labels.done}</span>}
                  {item.moved !== 0 && !done && (
                    <span className="ml-2 inline-block rounded-full bg-brand-100 px-1.5 py-px align-middle text-[10px] font-medium uppercase tracking-wide text-brand-800">
                      {labels.newTime}
                    </span>
                  )}
                </span>
                {current && (
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${running ? 'bg-brand-600 text-white' : 'bg-white text-brand-700 ring-1 ring-brand-300'}`}>
                    {running ? labels.now : labels.next}
                  </span>
                )}
              </div>
              {controls && <div className="mt-1.5 pl-[3.75rem]">{controls(item, { current, running, done })}</div>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
