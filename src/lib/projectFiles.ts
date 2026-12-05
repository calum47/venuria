import type { createAdminClient } from '@/lib/supabase/admin'

/** Server only. Private buckets whose files live under `{team_id}/{project_id}/…` and are not removed by the database cascade. */
export const PROJECT_BUCKETS = ['guest-photos', 'project-documents', 'rsvp-media', 'inspo-board'] as const

type StorageAdmin = ReturnType<typeof createAdminClient>['storage']

/** Every file path under a prefix (Storage lists one level at a time; folders have no id). */
export async function listAllFiles(storage: StorageAdmin, bucket: string, prefix: string, depth = 0): Promise<string[]> {
  if (depth > 4) return []
  const out: string[] = []
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await storage.from(bucket).list(prefix, { limit: 100, offset })
    if (error || !data || data.length === 0) break
    for (const entry of data) {
      if (entry.id) out.push(`${prefix}/${entry.name}`)
      else out.push(...(await listAllFiles(storage, bucket, `${prefix}/${entry.name}`, depth + 1)))
    }
    if (data.length < 100) break
  }
  return out
}

/** Removes every file under `prefix` in `bucket`. Returns how many could not be removed. */
export async function removeFilesUnder(storage: StorageAdmin, bucket: string, prefix: string): Promise<number> {
  const paths = await listAllFiles(storage, bucket, prefix)
  let leftover = 0
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await storage.from(bucket).remove(paths.slice(i, i + 100))
    if (error) leftover += paths.slice(i, i + 100).length
  }
  return leftover
}

/** Removes a deleted project's uploaded files. Returns how many could not be removed. */
export async function removeProjectFiles(storage: StorageAdmin, teamId: string, projectId: string): Promise<number> {
  let leftover = 0
  for (const bucket of PROJECT_BUCKETS) leftover += await removeFilesUnder(storage, bucket, `${teamId}/${projectId}`)
  return leftover
}
