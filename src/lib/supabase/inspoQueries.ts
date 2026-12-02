import { supabase } from './client'
import { INSPO_BUCKET, type InspoItem } from '@/lib/inspo'

/** Planner side (browser). RLS decides who may add or delete; the bucket policies follow the project in the path. */

export async function signInspoUrls(paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  if (paths.length === 0) return out
  const { data } = await supabase.storage.from(INSPO_BUCKET).createSignedUrls(paths, 3600)
  for (const s of data ?? []) if (s.path && s.signedUrl) out[s.path] = s.signedUrl
  return out
}

/** Uploads the JPEG, then inserts the row; if the insert fails the upload is removed. */
export async function addInspoImage(a: { teamId: string; projectId: string; jpeg: Blob }): Promise<InspoItem> {
  const path = `${a.teamId}/${a.projectId}/${crypto.randomUUID()}.jpg`
  const up = await supabase.storage.from(INSPO_BUCKET).upload(path, a.jpeg, { contentType: 'image/jpeg', upsert: false })
  if (up.error) throw up.error
  const { data, error } = await supabase
    .from('inspo_images')
    .insert({ project_id: a.projectId, storage_path: path, size_bytes: a.jpeg.size })
    .select('id')
    .single()
  if (error || !data) {
    await supabase.storage.from(INSPO_BUCKET).remove([path])
    throw error ?? new Error('insert failed')
  }
  const urls = await signInspoUrls([path])
  return { id: data.id as string, url: urls[path] ?? '', path, byCouple: false, canDelete: true }
}

export async function deleteInspoImage(id: string, path: string): Promise<void> {
  const { error } = await supabase.from('inspo_images').delete().eq('id', id)
  if (error) throw error
  await supabase.storage.from(INSPO_BUCKET).remove([path])
}
