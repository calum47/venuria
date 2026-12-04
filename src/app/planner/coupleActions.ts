'use server'

import { createHash, randomBytes } from 'node:crypto'
import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { COUPLE_EMAIL_DOMAIN, COUPLE_LINK_DAYS, isUsername } from '@/lib/couple'

// Couple accounts (migration 078), planner side. The planner's own session proves edit access to the
// project; the account itself is created with the service role (an auth user with a hidden email and
// a random password nobody knows), and the couple sets their password through a one-time link.

type Result = { ok: true; link?: string } | { ok: false; error: string }

async function plannerCanEdit(projectId: string): Promise<boolean> {
  const supabase = await createClient()
  const { data } = await supabase.rpc('planner_project_access', { pid: projectId })
  return data === 'edit'
}

async function origin(): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000'
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')
  return `${proto}://${host}`
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex')

/** A fresh one-time link; only its hash is stored. */
function newToken(): { token: string; hashed: string; expires: string } {
  const token = randomBytes(32).toString('base64url')
  return { token, hashed: hash(token), expires: new Date(Date.now() + COUPLE_LINK_DAYS * 86_400_000).toISOString() }
}

/** Whether a username is free (case-insensitive). */
export async function checkCoupleUsername(username: string): Promise<{ valid: boolean; free: boolean }> {
  if (!isUsername(username)) return { valid: false, free: false }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { valid: true, free: false }
  // Planners only: nobody else needs to probe which usernames exist.
  const { data: planner } = await supabase.from('planners').select('id').eq('user_id', user.id).maybeSingle()
  if (!planner) return { valid: true, free: false }
  const { data } = await createAdminClient().from('couple_accounts').select('user_id').ilike('username', username.trim().replace(/[%_]/g, '\\$&')).maybeSingle()
  return { valid: true, free: !data }
}

export async function createCoupleAccount(projectId: string, username: string): Promise<Result> {
  const t = await getTranslations('Couple')
  const name = username.trim()
  if (!isUsername(name)) return { ok: false, error: t('usernameInvalid') }
  if (!(await plannerCanEdit(projectId))) return { ok: false, error: t('noAccess') }

  const supabase = await createClient()
  const { data: me } = await supabase.from('planners').select('id').eq('user_id', (await supabase.auth.getUser()).data.user?.id ?? '').maybeSingle()
  const admin = createAdminClient()
  const { data: existing } = await admin.from('couple_accounts').select('user_id').eq('project_id', projectId).maybeSingle()
  if (existing) return { ok: false, error: t('alreadyHasAccount') }
  if (!(await checkCoupleUsername(name)).free) return { ok: false, error: t('usernameTaken') }

  const { data: created, error } = await admin.auth.admin.createUser({
    email: `${name.toLowerCase()}@${COUPLE_EMAIL_DOMAIN}`,
    password: randomBytes(24).toString('base64url') + 'Aa1!',
    email_confirm: true,
    user_metadata: { couple: true },
  })
  if (error || !created.user) return { ok: false, error: /already|registered|exists/i.test(error?.message ?? '') ? t('usernameTaken') : t('createFailed') }

  const tk = newToken()
  const { error: insErr } = await admin.from('couple_accounts').insert({
    user_id: created.user.id,
    project_id: projectId,
    username: name,
    created_by: me?.id ?? null,
    invite_token_hash: tk.hashed,
    invite_expires_at: tk.expires,
  })
  if (insErr) {
    await admin.auth.admin.deleteUser(created.user.id)
    return { ok: false, error: /duplicate|unique/i.test(insErr.message) ? t('usernameTaken') : t('createFailed') }
  }
  revalidatePath(`/planner/projects/${projectId}/settings`)
  return { ok: true, link: `${await origin()}/couple-setup?token=${tk.token}` }
}

/** A new "set your password" link (first time or a forgotten password). The old link stops working. */
export async function newCoupleLink(projectId: string): Promise<Result> {
  const t = await getTranslations('Couple')
  if (!(await plannerCanEdit(projectId))) return { ok: false, error: t('noAccess') }
  const tk = newToken()
  const { data, error } = await createAdminClient()
    .from('couple_accounts')
    .update({ invite_token_hash: tk.hashed, invite_expires_at: tk.expires })
    .eq('project_id', projectId)
    .select('user_id')
  if (error || !data || data.length === 0) return { ok: false, error: t('createFailed') }
  revalidatePath(`/planner/projects/${projectId}/settings`)
  return { ok: true, link: `${await origin()}/couple-setup?token=${tk.token}` }
}

/** Removes the couple's login. What they added (guests, seats, proofs) stays with the project. */
export async function removeCoupleAccount(projectId: string): Promise<Result> {
  const t = await getTranslations('Couple')
  if (!(await plannerCanEdit(projectId))) return { ok: false, error: t('noAccess') }
  const admin = createAdminClient()
  const { data } = await admin.from('couple_accounts').select('user_id').eq('project_id', projectId).maybeSingle()
  if (!data) return { ok: true }
  const { error } = await admin.auth.admin.deleteUser(data.user_id as string)
  if (error) return { ok: false, error: t('removeFailed') }
  revalidatePath(`/planner/projects/${projectId}/settings`)
  return { ok: true }
}
