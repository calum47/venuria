'use client'

import InspoBoard from '@/components/inspo/InspoBoard'
import { addInspoImage, deleteInspoImage } from '@/lib/supabase/inspoQueries'
import type { InspoItem } from '@/lib/inspo'

export default function InspoPlanner({ teamId, projectId, canEdit, initial }: { teamId: string; projectId: string; canEdit: boolean; initial: InspoItem[] }) {
  return (
    <InspoBoard
      initial={initial}
      canAdd={canEdit}
      onAdd={(jpeg) => addInspoImage({ teamId, projectId, jpeg })}
      onRemove={(item) => deleteInspoImage(item.id, item.path)}
    />
  )
}
