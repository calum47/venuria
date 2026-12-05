'use server'

import { revalidatePath } from 'next/cache'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { resolveUserRole } from '@/lib/supabase/role'
import { projectTitle } from '@/lib/projectTitle'
import { removeFilesUnder, removeProjectFiles } from '@/lib/projectFiles'

/*
 * Admin deletes of logins and venues. Both are permanent. Each has a preview (what goes, what blocks it) that the
 * confirmation dialog shows, and the delete recomputes the preview server-side, so a stale dialog can't skip a block.
 * The service-role client is used only after the caller is checked to be the admin.
 */

type Admin = ReturnType<typeof createAdminClient>
type Named = { name: string } | null

export type ProjectRef = { id: string; title: string; owner: string | null; team: string | null }

export type AccountPreview = {
  userId: string
  name: string
  email: string
  roles: ('planner' | 'venue' | 'vendor' | 'couple')[]
  venueName: string | null
  companyName: string | null
  planner: {
    teamName: string
    isManager: boolean
    othersInTeam: number
    managerName: string | null
    projects: ProjectRef[]
    teamDeleted: boolean
  } | null
  blocked: 'admin' | 'managerWithTeam' | null
}

export type CompanyPreview = {
  companyId: string
  name: string
  catalogItems: number
  /** Placed pieces or table-setting templates that point at its catalog: deleting would strip them, so it blocks. */
  catalogInUse: number
  projects: ProjectRef[]
  logins: { userId: string; name: string; email: string; otherRoles: boolean }[]
  /** Its own stock team (vendor-only company), deleted with it. */
  teamDeleted: boolean
  directoryEntries: number
}

export type VenuePreview = {
  venueId: string
  name: string
  areas: number
  stockItems: number
  projects: ProjectRef[]
  managers: { userId: string; name: string; email: string; otherRoles: boolean }[]
  catalogInUse: number
}

/** The caller must be the admin. Returns the service-role client, or null. */
async function adminOnly(): Promise<Admin | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null
  const { role } = await resolveUserRole(supabase, user.id)
  return role === 'admin' ? createAdminClient() : null
}

async function buildAccountPreview(db: Admin, userId: string): Promise<AccountPreview | null> {
  const [{ data: planner }, { data: vm }, { data: rm }, { data: couple }, { data: admin }] = await Promise.all([
    db.from('planners').select('id, name, email, role, team_id, teams(name)').eq('user_id', userId).maybeSingle(),
    db.from('venue_managers').select('name, email, venues(name)').eq('user_id', userId).maybeSingle(),
    db.from('rental_managers').select('name, email, rental_companies(name)').eq('user_id', userId).maybeSingle(),
    db.from('couple_accounts').select('username, projects(couple_names)').eq('user_id', userId).maybeSingle(),
    db.from('admins').select('user_id').eq('user_id', userId).maybeSingle(),
  ])
  const { data: authUser } = await db.auth.admin.getUserById(userId)
  if (!authUser?.user && !planner && !vm && !rm && !couple) return null

  const roles: AccountPreview['roles'] = []
  if (planner) roles.push('planner')
  if (vm) roles.push('venue')
  if (rm) roles.push('vendor')
  if (couple) roles.push('couple')

  let plannerInfo: AccountPreview['planner'] = null
  let blocked: AccountPreview['blocked'] = admin ? 'admin' : null
  if (planner) {
    const [{ data: team }, { data: companies }] = await Promise.all([
      db.from('planners').select('id, name, role').eq('team_id', planner.team_id),
      db.from('rental_companies').select('id').eq('team_id', planner.team_id),
    ])
    const others = (team ?? []).filter((p) => p.id !== planner.id)
    // Alone on the team: every team project is theirs (including ones left by earlier members). Otherwise: the ones they created.
    const projectQuery = db.from('projects').select('id, couple_names, venues(name)').order('created_at')
    const { data: projects } = others.length === 0 ? await projectQuery.eq('team_id', planner.team_id) : await projectQuery.eq('planner_id', planner.id)
    const manager = others.find((p) => p.role === 'manager') ?? null
    const isManager = planner.role === 'manager'
    if (isManager && others.length > 0 && !blocked) blocked = 'managerWithTeam'
    plannerInfo = {
      teamName: (planner.teams as unknown as Named)?.name ?? '',
      isManager,
      othersInTeam: others.length,
      managerName: manager?.name ?? null,
      projects: (projects ?? []).map((p) => ({
        id: p.id as string,
        title: projectTitle(p.couple_names as string | null, (p.venues as unknown as Named)?.name ?? ''),
        owner: planner.name as string,
        team: (planner.teams as unknown as Named)?.name ?? null,
      })),
      // A team of one goes with its last planner, unless a vendor company keeps its stock there (dual role, migration 099).
      teamDeleted: others.length === 0 && (companies ?? []).length === 0,
    }
  }

  const email = authUser?.user?.email ?? (planner?.email as string) ?? (vm?.email as string) ?? (rm?.email as string) ?? ''
  return {
    userId,
    name: (planner?.name as string) ?? (vm?.name as string) ?? (rm?.name as string) ?? (couple?.username as string) ?? email,
    email,
    roles,
    venueName: (vm?.venues as unknown as Named)?.name ?? null,
    companyName: (rm?.rental_companies as unknown as Named)?.name ?? null,
    planner: plannerInfo,
    blocked,
  }
}

export async function previewAccountDelete(userId: string): Promise<{ preview?: AccountPreview; error?: string }> {
  const t = await getTranslations('Errors')
  const db = await adminOnly()
  if (!db) return { error: t('adminAccessRequired') }
  const preview = await buildAccountPreview(db, userId)
  return preview ? { preview } : { error: t('accountNotFound') }
}

/** Deletes a project as the admin: the database cascades its rows; the couple login and uploaded files are removed here. */
async function deleteProjectAsAdmin(db: Admin, projectId: string): Promise<number> {
  const { data: project } = await db.from('projects').select('id, team_id').eq('id', projectId).maybeSingle()
  if (!project) return 0
  const { data: couple } = await db.from('couple_accounts').select('user_id').eq('project_id', projectId).maybeSingle()
  const { error } = await db.from('projects').delete().eq('id', projectId)
  if (error) throw new Error(error.message)
  if (couple?.user_id) await db.auth.admin.deleteUser(couple.user_id as string).catch(() => null)
  try {
    return await removeProjectFiles(db.storage, project.team_id as string, projectId)
  } catch {
    return 1
  }
}

export async function deleteAccount(formData: FormData): Promise<{ ok?: true; warning?: string; error?: string }> {
  const t = await getTranslations('Errors')
  const db = await adminOnly()
  if (!db) return { error: t('adminAccessRequired') }

  const userId = (formData.get('userId') as string) ?? ''
  const typed = ((formData.get('confirm') as string | null) ?? '').trim().toLowerCase()
  const withProjects = formData.get('deleteProjects') === 'yes'

  const p = await buildAccountPreview(db, userId)
  if (!p) return { error: t('accountNotFound') }
  if (!typed || typed !== p.email.trim().toLowerCase()) return { error: t('confirmTextMismatch') }
  if (p.blocked === 'admin') return { error: t('cannotDeleteAdmin') }
  if (p.blocked === 'managerWithTeam') return { error: t('managerHasTeam') }

  let leftover = 0
  let teamId: string | null = null
  if (p.planner) {
    const { data: me } = await db.from('planners').select('id, team_id').eq('user_id', userId).single()
    if (!me) return { error: t('accountNotFound') }
    teamId = me.team_id as string
    if (p.planner.othersInTeam === 0) {
      if (p.planner.projects.length > 0 && !withProjects) return { error: t('plannerHasProjects') }
      for (const pr of p.planner.projects) leftover += await deleteProjectAsAdmin(db, pr.id)
    } else {
      // Projects stay with the team: the Manager becomes the creator, and is assigned wherever this planner was the only one.
      const { data: manager } = await db.from('planners').select('id').eq('team_id', teamId).eq('role', 'manager').neq('id', me.id).maybeSingle()
      if (!manager) return { error: t('teamHasNoManager') }
      const { error: moveErr } = await db.from('projects').update({ planner_id: manager.id }).eq('planner_id', me.id)
      if (moveErr) return { error: moveErr.message }
      const { data: mine } = await db.from('project_assignees').select('project_id').eq('planner_id', me.id)
      for (const a of mine ?? []) {
        const { count } = await db
          .from('project_assignees')
          .select('planner_id', { count: 'exact', head: true })
          .eq('project_id', a.project_id)
          .neq('planner_id', me.id)
        if (!count) {
          const { error: aErr } = await db.from('project_assignees').insert({ project_id: a.project_id, planner_id: manager.id })
          if (aErr) return { error: aErr.message }
        }
      }
    }
  }

  // Removing the login cascades its planner / venue manager / vendor / couple rows (and the sessions).
  const { error: delErr } = await db.auth.admin.deleteUser(userId)
  if (delErr) return { error: delErr.message }

  if (p.planner?.teamDeleted && teamId) {
    const { error: teamErr } = await db.from('teams').delete().eq('id', teamId)
    if (teamErr) leftover += 1
    else {
      for (const bucket of ['team-logos', 'stock-photos']) leftover += await removeFilesUnder(db.storage, bucket, teamId).catch(() => 1)
    }
  }

  revalidatePath('/admin', 'layout')
  return leftover === 0 ? { ok: true } : { ok: true, warning: t('deletedButSomeFilesRemain') }
}

/** Does this login have a role other than the one being removed? Then the login itself must stay. */
async function hasOtherRoles(db: Admin, uid: string, except: 'venue' | 'vendor'): Promise<boolean> {
  const [{ count: a }, { count: b }, { count: c }, { count: d }, { count: e }] = await Promise.all([
    db.from('planners').select('id', { count: 'exact', head: true }).eq('user_id', uid),
    except === 'vendor' ? Promise.resolve({ count: 0 }) : db.from('rental_managers').select('id', { count: 'exact', head: true }).eq('user_id', uid),
    db.from('couple_accounts').select('user_id', { count: 'exact', head: true }).eq('user_id', uid),
    db.from('admins').select('user_id', { count: 'exact', head: true }).eq('user_id', uid),
    except === 'venue' ? Promise.resolve({ count: 0 }) : db.from('venue_managers').select('id', { count: 'exact', head: true }).eq('user_id', uid),
  ])
  return (a ?? 0) + (b ?? 0) + (c ?? 0) + (d ?? 0) + (e ?? 0) > 0
}

/** Catalog items of an owner that are placed on a plan or used in a table-setting template. */
async function catalogUseCount(db: Admin, column: 'venue_id' | 'rental_company_id', ownerId: string): Promise<number> {
  const { data: items } = await db.from('catalog_items').select('id').eq(column, ownerId)
  const ids = (items ?? []).map((i) => i.id as string)
  if (ids.length === 0) return 0
  const [{ count: placed }, { count: templ }] = await Promise.all([
    db.from('layout_objects').select('id', { count: 'exact', head: true }).in('catalog_item_id', ids),
    db.from('table_setting_template_items').select('catalog_item_id', { count: 'exact', head: true }).in('catalog_item_id', ids),
  ])
  return (placed ?? 0) + (templ ?? 0)
}

async function buildCompanyPreview(db: Admin, companyId: string): Promise<CompanyPreview | null> {
  const { data: company } = await db.from('rental_companies').select('id, name, team_id').eq('id', companyId).maybeSingle()
  if (!company) return null
  const teamId = company.team_id as string | null
  const [{ count: catalogItems }, catalogInUse, { data: pv }, { data: managers }, { count: directoryEntries }, teamPlanners, teamCompanies] = await Promise.all([
    db.from('catalog_items').select('id', { count: 'exact', head: true }).eq('rental_company_id', companyId),
    catalogUseCount(db, 'rental_company_id', companyId),
    db.from('project_vendors').select('projects(id, couple_names, venues(name), planners(name), teams(name))').eq('rental_company_id', companyId),
    db.from('rental_managers').select('user_id, name, email').eq('rental_company_id', companyId),
    db.from('team_vendors').select('id', { count: 'exact', head: true }).eq('rental_company_id', companyId),
    teamId ? db.from('planners').select('id', { count: 'exact', head: true }).eq('team_id', teamId) : Promise.resolve({ count: 1 }),
    teamId ? db.from('rental_companies').select('id', { count: 'exact', head: true }).eq('team_id', teamId).neq('id', companyId) : Promise.resolve({ count: 1 }),
  ])
  type P = { id: string; couple_names: string | null; venues: Named; planners: Named; teams: Named } | null
  const projects = (pv ?? [])
    .map((r) => r.projects as unknown as P)
    .filter((p): p is NonNullable<P> => !!p)
    .map((p) => ({ id: p.id, title: projectTitle(p.couple_names, p.venues?.name ?? ''), owner: p.planners?.name ?? null, team: p.teams?.name ?? null }))
  const logins = await Promise.all(
    (managers ?? []).map(async (m) => ({
      userId: m.user_id as string,
      name: m.name as string,
      email: m.email as string,
      otherRoles: await hasOtherRoles(db, m.user_id as string, 'vendor'),
    })),
  )
  return {
    companyId,
    name: company.name as string,
    catalogItems: catalogItems ?? 0,
    catalogInUse,
    projects,
    logins,
    teamDeleted: !!teamId && (teamPlanners.count ?? 0) === 0 && (teamCompanies.count ?? 0) === 0,
    directoryEntries: directoryEntries ?? 0,
  }
}

export async function previewCompanyDelete(companyId: string): Promise<{ preview?: CompanyPreview; error?: string }> {
  const t = await getTranslations('Errors')
  const db = await adminOnly()
  if (!db) return { error: t('adminAccessRequired') }
  const preview = await buildCompanyPreview(db, companyId)
  return preview ? { preview } : { error: t('companyNotFound') }
}

export async function deleteCompany(formData: FormData): Promise<{ ok?: true; warning?: string; error?: string }> {
  const t = await getTranslations('Errors')
  const db = await adminOnly()
  if (!db) return { error: t('adminAccessRequired') }

  const companyId = (formData.get('companyId') as string) ?? ''
  const typed = ((formData.get('confirm') as string | null) ?? '').trim().toLowerCase()
  const withLogins = formData.get('deleteLogins') === 'yes'

  const c = await buildCompanyPreview(db, companyId)
  if (!c) return { error: t('companyNotFound') }
  if (!typed || typed !== c.name.trim().toLowerCase()) return { error: t('confirmTextMismatch') }
  if (c.projects.length > 0) return { error: t('companyHasProjects') }
  if (c.catalogInUse > 0) return { error: t('catalogInUse') }

  const { data: company } = await db.from('rental_companies').select('team_id').eq('id', companyId).single()
  // Its furniture catalog would otherwise be left with no owner (catalog_items.rental_company_id is SET NULL).
  const { error: catErr } = await db.from('catalog_items').delete().eq('rental_company_id', companyId)
  if (catErr) return { error: catErr.message }
  // Cascades its logins' vendor links; planners' vendor directory entries keep the name without the link.
  const { error } = await db.from('rental_companies').delete().eq('id', companyId)
  if (error) return { error: error.message }

  let leftover = 0
  if (c.teamDeleted && company?.team_id) {
    const teamId = company.team_id as string
    const { error: teamErr } = await db.from('teams').delete().eq('id', teamId)
    if (teamErr) leftover += 1
    else for (const bucket of ['team-logos', 'stock-photos']) leftover += await removeFilesUnder(db.storage, bucket, teamId).catch(() => 1)
  }
  if (withLogins) {
    for (const m of c.logins.filter((x) => !x.otherRoles)) {
      const { error: uErr } = await db.auth.admin.deleteUser(m.userId)
      if (uErr) leftover += 1
    }
  }

  revalidatePath('/admin', 'layout')
  return leftover === 0 ? { ok: true } : { ok: true, warning: t('deletedButSomeFilesRemain') }
}

async function buildVenuePreview(db: Admin, venueId: string): Promise<VenuePreview | null> {
  const { data: venue } = await db.from('venues').select('id, name').eq('id', venueId).maybeSingle()
  if (!venue) return null
  const [{ count: areas }, { count: stockItems }, { data: projects }, { data: managers }] = await Promise.all([
    db.from('rooms').select('id', { count: 'exact', head: true }).eq('venue_id', venueId),
    db.from('catalog_items').select('id', { count: 'exact', head: true }).eq('venue_id', venueId),
    db.from('projects').select('id, couple_names, planners(name), teams(name)').eq('venue_id', venueId).order('created_at'),
    db.from('venue_managers').select('user_id, name, email').eq('venue_id', venueId),
  ])
  const mgrs = await Promise.all(
    (managers ?? []).map(async (m) => ({
      userId: m.user_id as string,
      name: m.name as string,
      email: m.email as string,
      otherRoles: await hasOtherRoles(db, m.user_id as string, 'venue'),
    })),
  )
  const catalogInUse = await catalogUseCount(db, 'venue_id', venueId)
  return {
    venueId,
    name: venue.name as string,
    areas: areas ?? 0,
    stockItems: stockItems ?? 0,
    projects: (projects ?? []).map((p) => ({
      id: p.id as string,
      title: projectTitle(p.couple_names as string | null, venue.name as string),
      owner: (p.planners as unknown as Named)?.name ?? null,
      team: (p.teams as unknown as Named)?.name ?? null,
    })),
    managers: mgrs,
    catalogInUse,
  }
}

export async function previewVenueDelete(venueId: string): Promise<{ preview?: VenuePreview; error?: string }> {
  const t = await getTranslations('Errors')
  const db = await adminOnly()
  if (!db) return { error: t('adminAccessRequired') }
  const preview = await buildVenuePreview(db, venueId)
  return preview ? { preview } : { error: t('venueNotFound') }
}

export async function deleteVenue(formData: FormData): Promise<{ ok?: true; warning?: string; error?: string }> {
  const t = await getTranslations('Errors')
  const db = await adminOnly()
  if (!db) return { error: t('adminAccessRequired') }

  const venueId = (formData.get('venueId') as string) ?? ''
  const typed = ((formData.get('confirm') as string | null) ?? '').trim().toLowerCase()
  const withLogins = formData.get('deleteLogins') === 'yes'

  const v = await buildVenuePreview(db, venueId)
  if (!v) return { error: t('venueNotFound') }
  if (!typed || typed !== v.name.trim().toLowerCase()) return { error: t('confirmTextMismatch') }
  // Projects would keep running with their areas' tables and chairs gone, so a venue in use can't be deleted.
  if (v.projects.length > 0) return { error: t('venueHasProjects') }
  if (v.catalogInUse > 0) return { error: t('catalogInUse') }

  // Venue stock would otherwise be left with no owner (catalog_items.venue_id is SET NULL).
  const { error: stockErr } = await db.from('catalog_items').delete().eq('venue_id', venueId)
  if (stockErr) return { error: stockErr.message }
  // Cascades areas (rooms) and the venue manager links.
  const { error } = await db.from('venues').delete().eq('id', venueId)
  if (error) return { error: error.message }

  let leftover = await removeFilesUnder(db.storage, 'floor-plans', venueId).catch(() => 1)
  if (withLogins) {
    for (const m of v.managers.filter((x) => !x.otherRoles)) {
      const { error: uErr } = await db.auth.admin.deleteUser(m.userId)
      if (uErr) leftover += 1
    }
  }

  revalidatePath('/admin', 'layout')
  return leftover === 0 ? { ok: true } : { ok: true, warning: t('deletedButSomeFilesRemain') }
}
