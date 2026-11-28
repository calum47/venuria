'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getVendorContext } from '@/lib/supabase/vendorContext'
import { projectTitle } from '@/lib/projectTitle'

/** A vendor writes in one of its own threads (migration 062). The database function checks the project tag. */
export async function vendorAddNote(projectId: string, threadId: string, body: string) {
  const t = await getTranslations('Errors')
  const supabase = await createClient()
  const { error } = await supabase.rpc('vendor_add_note', { p_thread: threadId, p_body: body.slice(0, 1000) })
  if (error) return { error: error.code === '42501' ? t('requestNotFound') : error.code === '22023' ? t('vendorNoteInvalid') : error.message }
  revalidatePath(`/rental/projects/${projectId}/documents`)
  return { success: true }
}

export async function vendorMarkDocumentOpened(docId: string): Promise<void> {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(docId)) return
    const supabase = await createClient()
    await supabase.rpc('mark_document_opened', { p_doc: docId })
  } catch {
    // Best effort.
  }
}

export async function vendorMarkThreadSeen(threadId: string): Promise<void> {
  try {
    if (!/^[0-9a-f-]{36}$/i.test(threadId)) return
    const supabase = await createClient()
    await supabase.rpc('mark_thread_seen', { p_thread: threadId })
  } catch {
    // Best effort.
  }
}

export type VendorBellItem =
  | { kind: 'doc'; projectId: string; projectLabel: string; label: string; docKind: string; id: string }
  | { kind: 'notes'; projectId: string; projectLabel: string; title: string; count: number; id: string }

/**
 * The vendor's bell: documents the planner shared that this login has not opened, and notes or decisions the
 * planner wrote since this login last opened the thread. Read with the vendor's own session (RLS).
 */
export async function getVendorBell(): Promise<VendorBellItem[]> {
  try {
    const supabase = await createClient()
    const ctx = await getVendorContext(supabase)
    if (!ctx) return []
    const [docRes, openedRes, noteRes, seenRes, threadRes] = await Promise.all([
      supabase
        .from('project_documents')
        .select('id, project_id, version_group_id, version, kind, label, uploaded_by_vendor')
        .eq('uploaded_by_vendor', false)
        .order('created_at', { ascending: false })
        .limit(300),
      supabase.from('document_opened').select('document_id').eq('user_id', ctx.userId).limit(2000),
      supabase.from('project_thread_notes').select('thread_id, created_at').eq('side', 'planner').order('created_at', { ascending: false }).limit(500),
      supabase.from('thread_seen').select('thread_id, seen_at').eq('user_id', ctx.userId).limit(2000),
      supabase.from('project_vendor_threads').select('id, project_id, title').limit(1000),
    ])
    const opened = new Set((openedRes.data ?? []).map((r) => r.document_id as string))
    const latest = new Map<string, number>()
    for (const d of docRes.data ?? []) latest.set(d.version_group_id as string, Math.max(latest.get(d.version_group_id as string) ?? 0, d.version as number))
    const docs = (docRes.data ?? []).filter((d) => d.version === latest.get(d.version_group_id as string) && !opened.has(d.id as string))
    const seenAt = new Map((seenRes.data ?? []).map((r) => [r.thread_id as string, r.seen_at as string]))
    const threads = new Map((threadRes.data ?? []).map((x) => [x.id as string, x]))
    const counts = new Map<string, number>()
    for (const n of noteRes.data ?? []) {
      const seen = seenAt.get(n.thread_id as string)
      if (!seen || (n.created_at as string) > seen) counts.set(n.thread_id as string, (counts.get(n.thread_id as string) ?? 0) + 1)
    }
    const notes = [...counts.entries()].filter(([id]) => threads.has(id))

    const projectIds = [...new Set([...docs.map((d) => d.project_id as string), ...notes.map(([id]) => threads.get(id)!.project_id as string)])]
    const labels = new Map<string, string>()
    if (projectIds.length > 0) {
      const tc = await getTranslations('Common')
      const { data: projects } = await supabase.from('projects').select('id, couple_names, venues(name)').in('id', projectIds)
      for (const p of projects ?? []) {
        labels.set(p.id as string, projectTitle(p.couple_names as string | null, (p.venues as unknown as { name: string } | null)?.name ?? tc('project')))
      }
    }
    const label = (id: string) => labels.get(id) ?? '—'
    return [
      ...docs.map((d) => ({ kind: 'doc' as const, id: d.id as string, projectId: d.project_id as string, projectLabel: label(d.project_id as string), label: d.label as string, docKind: d.kind as string })),
      ...notes.map(([id, count]) => {
        const th = threads.get(id)!
        return { kind: 'notes' as const, id, projectId: th.project_id as string, projectLabel: label(th.project_id as string), title: th.title as string, count }
      }),
    ]
  } catch {
    return []
  }
}
