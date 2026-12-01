'use client'

import LiveSeats, { type SeatApi } from '@/app/planner/projects/[projectId]/live/LiveSeats'
import type { RawCatalog, RawObject, RawRoom } from '@/lib/seatFinder'
import { clearSeat, loadSeats, seatGuest } from './actions'

const api: SeatApi = {
  move: async (guestId, chairId) => {
    const r = await seatGuest(guestId, chairId)
    if (!r.ok) throw new Error(r.error)
  },
  unseat: async (_guestId, chairId) => {
    const r = await clearSeat(chairId)
    if (!r.ok) throw new Error(r.error)
  },
  reload: () => loadSeats(),
}

/** The planner's seat tool with the couple's own actions (and the room map shown). */
export default function CoupleSeats(props: {
  projectId: string
  guests: { id: string; name: string; rsvp_status: string | null; age_group: string | null }[]
  initialAssignments: { guest_id: string; layout_object_id: string }[]
  objects: RawObject[]
  catalog: RawCatalog
  rooms: RawRoom[]
}) {
  return <LiveSeats {...props} canEdit api={api} showMap variant="wide" />
}
