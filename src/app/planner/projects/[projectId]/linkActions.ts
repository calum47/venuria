'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { MAX_LINK_LABEL, normaliseUrl, type LinkItem } from '@/lib/projectLinks'
import { MAX_LINK_PASSWORD, decryptLinkPassword, encryptLinkPassword, linkSecretsReady } from '@/lib/linkSecretsServer'

// Website links (migration 097). Every call runs with the planner's own session, so RLS decides who may
// read or change a link (edit access to the project only). Passwords are encrypted here before they are
// stored and decrypted here one at a time; the browser never gets the stored value.

type Fail = { ok: false; error: string }
const COLS = 'id, label, url, shared_with_couple, password_cipher'
type Row = { id: string; label: string; url: string; shared_with_couple: boolean; password_cipher: string | null }

const toItem = (r: Row): LinkItem => ({ id: r.id, label: r.label, url: r.url, shared: r.shared_with_couple, hasPassword: r.password_cipher !== null })

function refresh(projectId: string) {
  revalidatePath(`/planner/projects/${projectId}`)
  revalidatePath('/client')
}

export type LinkInput = {
  id?: string
  label: string
  url: string
  shared: boolean
  needsPassword: boolean
  /** Empty on an existing link that already has one = keep the saved password. */
  password: string
}

export async function saveLink(projectId: string, input: LinkInput): Promise<{ ok: true; link: LinkItem } | Fail> {
  const t = await getTranslations('Links')
  const label = input.label.trim()
  const url = normaliseUrl(input.url)
  if (!label || label.length > MAX_LINK_LABEL) return { ok: false, error: t('errLabel') }
  if (!url) return { ok: false, error: t('errUrl') }
  const password = input.password
  if (password.length > MAX_LINK_PASSWORD) return { ok: false, error: t('errPasswordLong') }

  const supabase = await createClient()
  const patch: Record<string, unknown> = { label, url, shared_with_couple: input.shared }

  if (!input.needsPassword) {
    patch.password_cipher = null
  } else if (password) {
    if (!linkSecretsReady()) return { ok: false, error: t('errNoKey') }
    patch.password_cipher = encryptLinkPassword(password)
  } else if (!input.id) {
    return { ok: false, error: t('errPasswordMissing') }
  } else {
    // Ticked, left empty, existing link: keep the saved password, but only if there is one.
    const { data: current } = await supabase.from('project_links').select('password_cipher').eq('id', input.id).eq('project_id', projectId).maybeSingle()
    if (!current?.password_cipher) return { ok: false, error: t('errPasswordMissing') }
  }

  const query = input.id
    ? supabase.from('project_links').update(patch).eq('id', input.id).eq('project_id', projectId).select(COLS).single()
    : supabase.from('project_links').insert({ ...patch, project_id: projectId }).select(COLS).single()
  const { data, error } = await query
  if (error || !data) return { ok: false, error: t('errSave') }
  refresh(projectId)
  return { ok: true, link: toItem(data as Row) }
}

export async function setLinkShared(projectId: string, id: string, shared: boolean): Promise<{ ok: true } | Fail> {
  const t = await getTranslations('Links')
  const supabase = await createClient()
  const { data, error } = await supabase.from('project_links').update({ shared_with_couple: shared }).eq('id', id).eq('project_id', projectId).select('id')
  if (error || !data?.length) return { ok: false, error: t('errSave') }
  refresh(projectId)
  return { ok: true }
}

export async function deleteLink(projectId: string, id: string): Promise<{ ok: true } | Fail> {
  const t = await getTranslations('Links')
  const supabase = await createClient()
  const { data, error } = await supabase.from('project_links').delete().eq('id', id).eq('project_id', projectId).select('id')
  if (error || !data?.length) return { ok: false, error: t('errDelete') }
  refresh(projectId)
  return { ok: true }
}

/** The saved password of one link, for "show" and "copy". */
export async function revealLinkPassword(projectId: string, id: string): Promise<{ ok: true; password: string } | Fail> {
  const t = await getTranslations('Links')
  const supabase = await createClient()
  const { data } = await supabase.from('project_links').select('password_cipher').eq('id', id).eq('project_id', projectId).maybeSingle()
  const plain = data?.password_cipher ? decryptLinkPassword(data.password_cipher) : null
  if (plain === null) return { ok: false, error: t('errReveal') }
  return { ok: true, password: plain }
}
