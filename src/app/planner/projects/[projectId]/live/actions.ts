'use server'

import { createClient } from '@/lib/supabase/server'
import { checkShift, minutesIntoDay, zonedNow, applyShifts } from '@/lib/dayOf'
import { projectTimezone } from '@/lib/dayOfServer'
import type { DbTimetableShift } from '@/types/db'

/**
 * Live page actions (migration 071). They run with the planner's own session, so RLS decides (edit access only).
 * The checks are done here against fresh data, not trusted from the phone.
 */

export type ShiftResult =
  | { ok: true; shift: DbTimetableShift }
  | { ok: false; reason: 'zero' | 'limit' | 'too_short' | 'overlap' | 'before_midnight' | 'not_running' | 'error'; clashWith?: string; message?: string }

type BlockRow = { id: string; title: string; start_min: number; end_min: number; guest_visible: boolean; guest_title: string | null; is_transport: boolean }

async function dayContext(projectId: string, dayId: string) {
  const supabase = await createClient()
  const [dayRes, blocksRes, shiftsRes] = await Promise.all([
    supabase.from('project_days').select('id, day_date').eq('id', dayId).eq('project_id', projectId).maybeSingle(),
    supabase.from('timetable_blocks').select('id, title, start_min, end_min, guest_visible, guest_title, is_transport').eq('day_id', dayId),
    supabase.from('timetable_shifts').select('*').eq('day_id', dayId),
  ])
  if (!dayRes.data || blocksRes.error || shiftsRes.error) return null
  const tz = await projectTimezone(supabase, projectId)
  const nowMin = dayRes.data.day_date ? minutesIntoDay(dayRes.data.day_date, zonedNow(tz, Date.now())) : null
  return { supabase, blocks: (blocksRes.data ?? []) as BlockRow[], shifts: (shiftsRes.data ?? []) as DbTimetableShift[], nowMin }
}

/**
 * "From this item on, +/- N minutes". `minutes = 'finish'` = the running item ends now (its end moves to this minute).
 */
export async function addShift(projectId: string, dayId: string, blockId: string, minutes: number | 'finish'): Promise<ShiftResult> {
  const ctx = await dayContext(projectId, dayId)
  if (!ctx) return { ok: false, reason: 'error' }
  const block = ctx.blocks.find((b) => b.id === blockId)
  if (!block) return { ok: false, reason: 'error' }

  let mins: number
  if (minutes === 'finish') {
    const eff = applyShifts(ctx.blocks, ctx.shifts).find((b) => b.id === blockId)!
    if (ctx.nowMin === null || ctx.nowMin < eff.start_min || ctx.nowMin >= eff.end_min) return { ok: false, reason: 'not_running' }
    mins = ctx.nowMin - eff.end_min
  } else {
    mins = Math.round(minutes)
  }

  const blocks = ctx.blocks.map((b) => ({ ...b, title: b.guest_title?.trim() || b.title }))
  const check = checkShift(blocks, ctx.shifts, blockId, mins, ctx.nowMin)
  if (!check.ok) return { ok: false, reason: check.reason, clashWith: check.clashWith }

  const { data: { user } } = await ctx.supabase.auth.getUser()
  const { data, error } = await ctx.supabase
    .from('timetable_shifts')
    .insert({
      project_id: projectId,
      day_id: dayId,
      from_min: check.shift.from_min,
      anchor_block_id: blockId,
      label: (block.guest_title?.trim() || block.title).slice(0, 120),
      minutes: check.shift.minutes,
      extend: check.shift.extend,
      created_by: user?.id ?? null,
    })
    .select('*')
    .single()
  if (error) return { ok: false, reason: 'error', message: error.message }
  return { ok: true, shift: data as DbTimetableShift }
}

/** Undo one change: the times go back by that amount (the plan itself was never changed). */
export async function removeShift(projectId: string, dayId: string, shiftId: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const supabase = await createClient()
  const { error } = await supabase.from('timetable_shifts').delete().eq('id', shiftId).eq('project_id', projectId).eq('day_id', dayId)
  if (error) return { ok: false, message: error.message }
  return { ok: true }
}
