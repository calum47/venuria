'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { projectTitle } from '@/lib/projectTitle'
import { getTranslations } from 'next-intl/server'
import { removeProjectFiles } from '@/lib/projectFiles'

/**
 * Permanently deletes a project. The database cascades guests, layout, payments, RSVP data etc.; uploaded files are removed here afterwards.
 * The database decides who may delete (creator, or a manager/lead of the team). The typed title only guards against a mis-click.
 */
export async function deleteProject(formData: FormData): Promise<{ error?: string; warning?: string; ok?: boolean }> {
  const t = await getTranslations('Errors')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: t('notAuthenticated') }

  const projectId = formData.get('projectId') as string
  const typed = ((formData.get('confirm') as string | null) ?? '').trim().toLowerCase()
  if (!projectId) return { error: t('missingProject') }

  const { data: project } = await supabase
    .from('projects')
    .select('id, team_id, couple_names, venues(name)')
    .eq('id', projectId)
    .maybeSingle()
  if (!project) return { error: t('projectNotFoundOrYou2') }

  const title = projectTitle(project.couple_names, (project.venues as unknown as { name: string } | null)?.name ?? '')
  if (!typed || typed !== title.trim().toLowerCase()) return { error: t('theNameYouTypedDoes') }

  // The couple's login (migration 078) is an auth user: the cascade removes its row, not the login itself.
  const { data: couple } = await supabase.from('couple_accounts').select('user_id').eq('project_id', projectId).maybeSingle()

  const { data: deleted, error } = await supabase.from('projects').delete().eq('id', projectId).select('id')
  if (error) return { error: error.message }
  if (!deleted || deleted.length === 0) {
    return { error: t('onlyThePlannerWhoCreated') }
  }

  if (couple?.user_id) {
    try {
      await createAdminClient().auth.admin.deleteUser(couple.user_id as string)
    } catch {
      console.error('[projects/delete] could not remove the couple login', couple.user_id)
    }
  }

  // The row is gone; now remove the files. A failure here must not undo or hide the delete.
  let leftover = 0
  try {
    leftover = await removeProjectFiles(createAdminClient().storage, project.team_id as string, projectId)
  } catch {
    leftover = -1
  }

  revalidatePath('/planner')
  revalidatePath('/planner/stock')
  return leftover === 0 ? { ok: true } : { ok: true, warning: t('theProjectWasDeletedBut') }
}
