import { NextResponse } from 'next/server'
import { aiGate, AI_MSG } from '@/lib/aiGuard'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { DOCUMENTS_BUCKET, MAX_PDF_BYTES } from '@/lib/payments'
import { describeWithClaude } from '@/lib/docDescribeServer'

// "Read with AI" on the vendor's send-a-document form: suggests a name and a type for a PDF the vendor has just
// uploaded. Same shape as /api/payments/extract: the file is downloaded AS THE SIGNED-IN USER, so storage
// policies decide who may read it (a vendor can read the files it uploaded itself, migration 063).

export const runtime = 'nodejs'
export const maxDuration = 60

const PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.pdf$/i

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status })
}

export async function POST(request: Request) {
  const t = await getTranslations('Pay')
  let path: unknown
  try {
    path = ((await request.json()) as { path?: unknown }).path
  } catch {
    return fail(400, 'bad_request', t('extractBadRequest'))
  }
  if (typeof path !== 'string' || !PATH_RE.test(path)) return fail(400, 'bad_request', t('extractBadPath'))

  const supabase = await createClient()
  const { data: userData } = await supabase.auth.getUser()
  if (!userData.user) return fail(401, 'unauthorized', t('extractSignIn'))
  const gate = await aiGate(supabase, userData.user.id, ['planner', 'rental'], 'document_describe')
  if (!gate.ok) return fail(gate.status, gate.code, (await getTranslations('Errors'))(AI_MSG[gate.code]))

  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) return fail(503, 'not_configured', t('extractNotConfigured'))

  const { data: blob, error: dlErr } = await supabase.storage.from(DOCUMENTS_BUCKET).download(path)
  if (dlErr || !blob) return fail(404, 'not_found', t('extractNotFound'))
  if (blob.size === 0 || blob.size > MAX_PDF_BYTES) return fail(413, 'too_large', t('extractTooLarge'))
  const bytes = Buffer.from(await blob.arrayBuffer())
  if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') return fail(400, 'bad_pdf', t('notValidPdf'))

  const out = await describeWithClaude(bytes, { apiKey, model: process.env.ANTHROPIC_MODEL }, t)
  if (!out.ok) return fail(out.status, out.code, out.message)
  return NextResponse.json(out)
}
