import { NextResponse } from 'next/server'
import { aiGate } from '@/lib/aiGuard'
import { createClient } from '@/lib/supabase/server'
import { translateTexts } from '@/lib/rsvpTranslateServer'
import { TRANSLATED_FIELDS, mergeTranslations, needsTranslation } from '@/lib/rsvpTranslations'
import { guestText } from '@/lib/dayOfServer'

/**
 * Translates the planner's RSVP page text into ES / EN / FR and stores it. Read and written with the planner's own session, so RLS
 * decides access. Only text without an up-to-date translation is sent to Claude, so a no-change call costs nothing.
 */
export const runtime = 'nodejs'
export const maxDuration = 60

type Row = Record<string, unknown> & { id?: string; translations?: unknown }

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

  const [cfgQ, photosQ, hotelsQ, eventsQ, blocksQ, daysQ] = await Promise.all([
    supabase.from('project_rsvp').select('*').eq('project_id', projectId).maybeSingle(),
    supabase.from('project_rsvp_photos').select('*').eq('project_id', projectId),
    supabase.from('project_rsvp_hotels').select('*').eq('project_id', projectId),
    supabase.from('project_rsvp_events').select('*').eq('project_id', projectId),
    // Timetable items guests see on the day (migration 071): their guest text, stored in guest_translations under 'title'.
    supabase.from('timetable_blocks').select('id, title, guest_title, guest_translations').eq('project_id', projectId).eq('guest_visible', true),
    // Migration 107: the events guests answer for (empty until that migration has run).
    supabase.from('project_rsvp_days').select('*').eq('project_id', projectId),
  ])
  const cfg = cfgQ.data as Row | null
  if (!cfg) return NextResponse.json({ ok: true, translated: 0 })

  type Target = { table: keyof typeof TRANSLATED_FIELDS; key: Record<string, string>; row: Row; col?: string }
  const targets: Target[] = [
    { table: 'project_rsvp', key: { project_id: projectId }, row: cfg },
    ...((photosQ.data ?? []) as Row[]).map((row) => ({ table: 'project_rsvp_photos' as const, key: { id: String(row.id) }, row })),
    ...((hotelsQ.data ?? []) as Row[]).map((row) => ({ table: 'project_rsvp_hotels' as const, key: { id: String(row.id) }, row })),
    ...((eventsQ.data ?? []) as Row[]).map((row) => ({ table: 'project_rsvp_events' as const, key: { id: String(row.id) }, row })),
    ...((daysQ.data ?? []) as Row[]).map((row) => ({ table: 'project_rsvp_days' as const, key: { id: String(row.id) }, row })),
    ...((blocksQ.data ?? []) as Row[]).map((row) => ({
      table: 'timetable_blocks' as const,
      key: { id: String(row.id) },
      // The text guests see: the guest title, or the block's own title.
      row: { ...row, title: guestText(row as { title: string; guest_title: string | null }), translations: row.guest_translations },
      col: 'guest_translations',
    })),
  ]

  // One request for everything that is out of date.
  const todo: { id: string; text: string }[] = []
  targets.forEach((tg, i) => {
    for (const f of TRANSLATED_FIELDS[tg.table]) {
      const text = tg.row[f] as string | null
      if (needsTranslation(tg.row.translations, f, text)) todo.push({ id: `${i}:${f}`, text: text!.trim() })
    }
  })
  if (todo.length === 0) return NextResponse.json({ ok: true, translated: 0 })
  const gate = await aiGate(supabase, user.id, ['planner'])
  if (!gate.ok) return NextResponse.json({ ok: false, reason: gate.code }, { status: gate.status })

  const out = await translateTexts(todo, { apiKey, model: process.env.ANTHROPIC_MODEL })
  if (!out.ok) return NextResponse.json({ ok: false, reason: out.reason }, { status: 502 })

  let failed = 0
  for (let i = 0; i < targets.length; i++) {
    const tg = targets[i]
    const fresh: Record<string, Record<'es' | 'en' | 'fr', string>> = {}
    for (const f of TRANSLATED_FIELDS[tg.table]) if (out.items[`${i}:${f}`]) fresh[f] = out.items[`${i}:${f}`]
    if (Object.keys(fresh).length === 0) continue
    const texts = Object.fromEntries(TRANSLATED_FIELDS[tg.table].map((f) => [f, tg.row[f] as string | null]))
    const translations = mergeTranslations(tg.row.translations, texts, fresh)
    let q = supabase.from(tg.table).update({ [tg.col ?? 'translations']: translations })
    for (const [k, v] of Object.entries(tg.key)) q = q.eq(k, v)
    const { error } = await q
    if (error) failed++
  }
  const missing = todo.filter((t) => !out.items[t.id]).length
  return NextResponse.json({ ok: failed === 0 && missing === 0, translated: Object.keys(out.items).length })
}
