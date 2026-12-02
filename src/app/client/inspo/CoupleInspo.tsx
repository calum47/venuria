'use client'

import InspoBoard from '@/components/inspo/InspoBoard'
import { supabase } from '@/lib/supabase/client'
import { INSPO_BUCKET, type InspoItem } from '@/lib/inspo'
import { prepareInspoUpload, registerInspo, removeInspo } from '../actions'

export default function CoupleInspo({ initial }: { initial: InspoItem[] }) {
  async function add(jpeg: Blob): Promise<InspoItem> {
    const prep = await prepareInspoUpload(jpeg.size)
    if (!prep.ok) throw new Error(prep.error)
    const up = await supabase.storage.from(INSPO_BUCKET).uploadToSignedUrl(prep.path, prep.token, jpeg, { contentType: 'image/jpeg' })
    if (up.error) throw new Error()
    const done = await registerInspo(prep.path, jpeg.size)
    if (!done.ok) throw new Error(done.error)
    return done.item
  }
  async function remove(item: InspoItem) {
    const res = await removeInspo(item.id)
    if (!res.ok) throw new Error(res.error)
  }
  return <InspoBoard initial={initial} canAdd onAdd={add} onRemove={remove} />
}
