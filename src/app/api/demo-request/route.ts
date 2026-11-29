import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Public endpoint behind the landing page's "Request a demo" form. Stores the request in public.demo_requests
 * using the service role (the table has no browser-facing policies).
 *
 * Spam protection is deliberately light: a hidden "website" field that real people never fill in, strict length
 * limits, and a per-IP cap kept in memory. The in-memory cap only holds within one server instance (serverless
 * instances don't share it), so it slows a casual abuser but is not a hard limit.
 */

const ROLES = ['planner', 'venue', 'rental', 'other'] as const
const MAX_BODY = 8_000
const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 5
const hits = new Map<string, number[]>()

function tooMany(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent)
    return true
  }
  recent.push(now)
  hits.set(ip, recent)
  return false
}

const clean = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export async function POST(request: NextRequest) {
  const raw = await request.text()
  if (raw.length > MAX_BODY) return NextResponse.json({ ok: false }, { status: 413 })
  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw)
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 })
  }

  // Honeypot: pretend it worked so bots don't learn anything.
  if (clean(body.website, 200)) return NextResponse.json({ ok: true })

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (tooMany(ip)) return NextResponse.json({ ok: false }, { status: 429 })

  const name = clean(body.name, 120)
  const email = clean(body.email, 254)
  const role = clean(body.role, 20)
  const company = clean(body.company, 160)
  const message = clean(body.message, 2000)
  const locale = clean(body.locale, 8)

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  if (!name || !emailOk || !(ROLES as readonly string[]).includes(role) || body.consent !== true) {
    return NextResponse.json({ ok: false, reason: 'invalid' }, { status: 400 })
  }

  const { error } = await createAdminClient()
    .from('demo_requests')
    .insert({ name, email, role, company: company || null, message: message || null, locale: locale || null })
  if (error) return NextResponse.json({ ok: false }, { status: 500 })
  return NextResponse.json({ ok: true })
}
