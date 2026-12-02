import { NextResponse } from 'next/server'
import { aiGate } from '@/lib/aiGuard'
import { createClient } from '@/lib/supabase/server'
import { readDiets } from '@/lib/dietServer'
import { needsReading, staffToDietRow, type DietRow } from '@/lib/diets'

/**
 * "Count diets": reads the dietary answers that are new or changed since the last count and stores the
 * labels. Runs only when the planner clicks; read and written with the planner's own session (RLS decides).
 * Only the answer texts go to Claude, keyed by position: no guest names or ids leave Venuria.
 */
export const runtime = 'nodejs'
export const maxDuration = 60

const BATCH = 150

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ ok: false, reason: 'unauthorized' }, { status: 401 })
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return NextResponse.json({ ok: false, reason: 'not_configured' }, { status: 503 })

  const body = (await request.json().catch(() => null)) as { projectId?: unknown } | null
  const projectId = typeof body?.projectId === 'string' ? body.projectId : ''
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return NextResponse.json({ ok: false, reason: 'bad_request' }, { status: 400 })

  const { data: access } = await supabase.rpc('planner_project_access', { pid: projectId })
  if (access !== 'edit') return NextResponse.json({ ok: false, reason: 'forbidden' }, { status: 403 })

  const { data: rows, error } = await supabase
    .from('guests')
    .select('id, name, dietary, rsvp_status, invitation_status, age_group, diet_ai, diet_ai_source, diet_planner, diet_planner_source')
    .eq('project_id', projectId)
  if (error) return NextResponse.json({ ok: false, reason: 'load_failed' }, { status: 500 })

  const { data: staffRows, error: staffError } = await supabase
    .from('project_staff')
    .select('id, name, dietary, diet_ai, diet_ai_source, diet_planner, diet_planner_source')
    .eq('project_id', projectId)
  if (staffError) return NextResponse.json({ ok: false, reason: 'load_failed' }, { status: 500 })

  // Guests and staff are read the same way; staff answers live in their own table.
  const todo = [
    ...((rows ?? []) as DietRow[]).map((r) => ({ row: r, table: 'guests' as const })),
    ...(staffRows ?? []).map((r) => ({ row: staffToDietRow(r), table: 'project_staff' as const })),
  ].filter((x) => needsReading(x.row))
  let read = 0
  // Counted against the daily AI cap only when there is something to send.
  if (todo.length > 0) {
    const gate = await aiGate(supabase, user.id, ['planner'], 'diet_count')
    if (!gate.ok) return NextResponse.json({ ok: false, reason: gate.code }, { status: gate.status })
  }
  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH)
    const out = await readDiets(batch.map((x, k) => ({ key: `g${k}`, text: x.row.dietary!.trim() })), { apiKey, model: process.env.ANTHROPIC_MODEL })
    if (!out.ok) return NextResponse.json({ ok: false, reason: out.reason, read }, { status: 502 })
    for (const [k, x] of batch.entries()) {
      const labels = out.labels.get(`g${k}`)
      if (!labels) continue
      const { error: upErr } = await supabase
        .from(x.table)
        .update({ diet_ai: labels.join('; ').slice(0, 300), diet_ai_source: x.row.dietary!.trim() })
        .eq('id', x.row.id)
      if (!upErr) read++
    }
  }
  await supabase.from('projects').update({ diet_counted_at: new Date().toISOString() }).eq('id', projectId)
  return NextResponse.json({ ok: true, read, total: todo.length })
}
