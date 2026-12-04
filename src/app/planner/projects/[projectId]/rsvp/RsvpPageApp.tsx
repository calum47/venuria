'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { useLeaveGuard } from '@/hooks/useLeaveGuard'
import RsvpPanel from '../guests/RsvpPanel'

type PanelProps = React.ComponentProps<typeof RsvpPanel>

/** The RSVP page editor on its own page: warns before leaving with unsaved text, read-only for view-only planners. */
export default function RsvpPageApp(props: Omit<PanelProps, 'onDirty'>) {
  const t = useTranslations('Guests')
  const [dirty, setDirty] = useState(false)
  useLeaveGuard(dirty, t('leaveUnsaved'))
  return (
    <fieldset disabled={props.readOnly} className="m-0 min-w-0 border-0 p-0">
      <RsvpPanel {...props} onDirty={setDirty} />
    </fieldset>
  )
}
