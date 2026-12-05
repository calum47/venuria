// Server only: imported by the couple's Home page and server actions.
import type { createAdminClient } from '@/lib/supabase/admin'
import type { LinkItem } from '@/lib/projectLinks'

type Admin = ReturnType<typeof createAdminClient>
type Row = { id: string; label: string; url: string; password: string | null; vendor_id: string; team_vendors: { name: string; team_id: string } | null }

/**
 * Links the planner shared with couples on the vendors of this wedding (migration 104), named "Vendor · Link".
 * The couple has no row access: this runs with the service role, so it checks the team and the wedding itself.
 * `vendorLinks` is team_vendor_links() (every vendor on every wedding); only this project's rows count.
 */
export async function coupleVendorLinks(admin: Admin, teamId: string, projectId: string, vendorLinks: { vendor_id: string; project_id: string }[]): Promise<LinkItem[]> {
  const rows = await sharedRows(admin, teamId, projectId, vendorLinks)
  return rows.map((r) => ({ id: r.id, label: `${r.team_vendors?.name ?? ''} · ${r.label}`, url: r.url, shared: true, hasPassword: r.password !== null }))
}

/** The password of one shared link, only if its vendor is on this couple's wedding. */
export async function coupleVendorLinkPassword(admin: Admin, projectId: string, linkId: string): Promise<string | null> {
  const { data: project } = await admin.from('projects').select('team_id').eq('id', projectId).maybeSingle()
  if (!project?.team_id) return null
  const { data: links } = await admin.rpc('team_vendor_links')
  const rows = await sharedRows(admin, project.team_id as string, projectId, (links ?? []) as { vendor_id: string; project_id: string }[], linkId)
  return rows[0]?.password ?? null
}

async function sharedRows(admin: Admin, teamId: string, projectId: string, vendorLinks: { vendor_id: string; project_id: string }[], onlyId?: string): Promise<Row[]> {
  const vendorIds = [...new Set(vendorLinks.filter((l) => l.project_id === projectId).map((l) => l.vendor_id))]
  if (vendorIds.length === 0) return []
  let q = admin
    .from('vendor_links')
    .select('id, label, url, password, vendor_id, team_vendors!inner(name, team_id)')
    .in('vendor_id', vendorIds)
    .eq('shared_with_couple', true)
    .eq('team_vendors.team_id', teamId)
  if (onlyId) q = q.eq('id', onlyId)
  const { data } = await q.order('position').order('created_at')
  return ((data ?? []) as unknown as Row[]).sort((a, b) => (a.team_vendors?.name ?? '').localeCompare(b.team_vendors?.name ?? ''))
}
