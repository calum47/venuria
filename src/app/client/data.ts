// Server only: uses the service-role client. Never import from a client component.
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getCoupleContext, type CoupleContext } from '@/lib/supabase/coupleContext'

/**
 * The couple area loads its data with the service role, always filtered to the couple's one project and to
 * the columns they may see. Call this first on every couple page.
 */
export async function requireCouple(): Promise<{ ctx: CoupleContext; admin: ReturnType<typeof createAdminClient> }> {
  const supabase = await createClient()
  const ctx = await getCoupleContext(supabase)
  if (!ctx) redirect('/login')
  return { ctx, admin: createAdminClient() }
}

export async function loadCoupleProject(admin: ReturnType<typeof createAdminClient>, projectId: string) {
  const { data } = await admin
    .from('projects')
    .select('id, team_id, venue_id, couple_names, event_date, budget_total, venues(name), teams(currency)')
    .eq('id', projectId)
    .maybeSingle()
  if (!data) return null
  return {
    id: data.id as string,
    teamId: data.team_id as string,
    venueId: data.venue_id as string | null,
    coupleNames: data.couple_names as string | null,
    eventDate: data.event_date as string | null,
    budgetTotal: data.budget_total === null ? null : Number(data.budget_total),
    venueName: (data.venues as unknown as { name: string } | null)?.name ?? '',
    currency: (data.teams as unknown as { currency: string } | null)?.currency ?? 'EUR',
  }
}
