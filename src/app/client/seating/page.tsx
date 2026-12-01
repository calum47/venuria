import { getTranslations } from 'next-intl/server'
import type { RawCatalog, RawObject, RawRoom } from '@/lib/seatFinder'
import { requireCouple, loadCoupleProject } from '../data'
import CoupleSeats from '../CoupleSeats'

/** Seating: the rooms from above, tables and chairs; the couple seats guests (they cannot move furniture). */
export default async function CoupleSeatingPage() {
  const { ctx, admin } = await requireCouple()
  const t = await getTranslations('CoupleArea')
  const project = await loadCoupleProject(admin, ctx.projectId)
  if (!project) return <p className="text-sm text-gray-500">{t('noProject')}</p>

  const [objectsRes, guestsRes, seatsRes, roomsRes] = await Promise.all([
    admin.from('layout_objects').select('id, room_id, catalog_item_id, position_x_cm, position_y_cm, rotation_deg, extra_data').eq('project_id', ctx.projectId),
    admin.from('guests').select('id, name, rsvp_status, invitation_status').eq('project_id', ctx.projectId).order('name'),
    admin.from('seat_assignments').select('guest_id, layout_object_id').eq('project_id', ctx.projectId),
    project.venueId
      ? admin.from('rooms').select('id, name, floor_polygon, bounding_box_width_cm, bounding_box_depth_cm').eq('venue_id', project.venueId)
      : Promise.resolve({ data: [] }),
  ])
  const objects = (objectsRes.data ?? []) as RawObject[]
  const catalogIds = [...new Set(objects.map((o) => o.catalog_item_id))]
  const { data: catalogRows } = catalogIds.length
    ? await admin.from('catalog_items').select('id, name, category, width_cm, depth_cm').in('id', catalogIds)
    : { data: [] as { id: string; name: string; category: string; width_cm: number; depth_cm: number }[] }
  const catalog: RawCatalog = Object.fromEntries((catalogRows ?? []).map((c) => [c.id, c]))
  const rooms: RawRoom[] = ((roomsRes.data ?? []) as { id: string; name: string; floor_polygon: { x: number; y: number }[] | null; bounding_box_width_cm: number; bounding_box_depth_cm: number }[]).map((r) => ({
    id: r.id,
    name: r.name,
    polygon: r.floor_polygon ?? [],
    widthCm: r.bounding_box_width_cm,
    depthCm: r.bounding_box_depth_cm,
  }))
  // Guests who declined or were turned down are not offered a seat.
  const guests = ((guestsRes.data ?? []) as { id: string; name: string; rsvp_status: string | null; invitation_status: string | null }[])
    .filter((g) => g.rsvp_status !== 'declined' && g.invitation_status !== 'rejected')
    .map(({ id, name, rsvp_status }) => ({ id, name, rsvp_status }))

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-semibold text-gray-900">{t('seatingTitle')}</h1>
        <p className="mt-0.5 text-sm text-gray-500">{t('seatingHint')}</p>
      </div>
      <CoupleSeats projectId={ctx.projectId} guests={guests} initialAssignments={seatsRes.data ?? []} objects={objects} catalog={catalog} rooms={rooms} />
    </div>
  )
}
