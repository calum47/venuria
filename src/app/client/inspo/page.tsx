import { getTranslations } from 'next-intl/server'
import { INSPO_BUCKET, type InspoItem } from '@/lib/inspo'
import { requireCouple } from '../data'
import PageHeader from '../PageHeader'
import CoupleInspo from './CoupleInspo'

/** The whole board: pictures the planner and the couple added. The couple can remove only their own. */
export default async function CoupleInspoPage() {
  const { ctx, admin } = await requireCouple()
  const t = await getTranslations('Inspo')
  const { data } = await admin.from('inspo_images').select('id, storage_path, uploaded_by_couple').eq('project_id', ctx.projectId).order('created_at')
  const rows = (data ?? []) as { id: string; storage_path: string; uploaded_by_couple: boolean }[]
  const signed = rows.length ? await admin.storage.from(INSPO_BUCKET).createSignedUrls(rows.map((r) => r.storage_path), 3600) : { data: [] }
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]))
  const initial: InspoItem[] = rows.map((r) => ({ id: r.id, url: urls.get(r.storage_path) ?? '', path: r.storage_path, byCouple: r.uploaded_by_couple, canDelete: r.uploaded_by_couple }))
  return (
    <div className="space-y-5">
      <PageHeader title={t('title')} hint={t('coupleHint')} />
      <CoupleInspo initial={initial} />
    </div>
  )
}
