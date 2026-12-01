'use server'

import { createHash } from 'node:crypto'
import { getTranslations } from 'next-intl/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { passwordProblem } from '@/lib/passwordPolicy'

/** The couple account a one-time link belongs to, if the link is still valid. */
export async function findCoupleByToken(token: string): Promise<{ userId: string; username: string } | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null
  const hashed = createHash('sha256').update(token).digest('hex')
  const { data } = await createAdminClient()
    .from('couple_accounts')
    .select('user_id, username, invite_expires_at')
    .eq('invite_token_hash', hashed)
    .maybeSingle()
  if (!data || !data.invite_expires_at || new Date(data.invite_expires_at as string) < new Date()) return null
  return { userId: data.user_id as string, username: data.username as string }
}

/** Sets the couple's password from the one-time link, then the link stops working. */
export async function setCouplePassword(token: string, password: string): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const t = await getTranslations('CoupleSetup')
  const tp = await getTranslations('Password')
  const account = await findCoupleByToken(token)
  if (!account) return { ok: false, error: t('linkInvalid') }
  const problem = passwordProblem(password, tp)
  if (problem) return { ok: false, error: problem }

  const admin = createAdminClient()
  const { error } = await admin.auth.admin.updateUserById(account.userId, { password })
  if (error) return { ok: false, error: /weak|pwned|leak/i.test(error.message) ? t('passwordWeak') : t('saveFailed') }
  await admin
    .from('couple_accounts')
    .update({ invite_token_hash: null, invite_expires_at: null, password_set_at: new Date().toISOString() })
    .eq('user_id', account.userId)
  return { ok: true, username: account.username }
}
