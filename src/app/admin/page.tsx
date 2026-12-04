import { createClient } from '@/lib/supabase/server'
import { SignOutButton } from '@/components/auth/SignOutButton'
import { CreateVenueForm } from './CreateVenueForm'
import VenueTimezoneSelect from './VenueTimezoneSelect'
import { CreateRentalCompanyForm } from './CreateRentalCompanyForm'
import { CreateAccountForm } from './CreateAccountForm'
import { AddVendorRoleForm } from './AddVendorRoleForm'
import { AddPlannerRoleForm } from './AddPlannerRoleForm'
import { VendorAccessList, type VendorAccessRow } from './VendorAccessList'
import { ResetPasswordForm, type ResettableAccount } from './ResetPasswordForm'
import { getTranslations } from 'next-intl/server'
import AdminTabs from './AdminTabs'

export default async function AdminPage() {
  const t = await getTranslations('Admin')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [{ data: venues }, { data: venueManagers }, { data: rentalCompanies }, { data: rentalManagers }, { data: planners }] =
    await Promise.all([
      supabase
        .from('venues')
        .select('id, name, max_capacity_persons, timezone, created_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('venue_managers')
        .select('id, name, email, user_id, venue_id, venues(name)')
        .order('created_at', { ascending: false }),
      supabase
        .from('rental_companies')
        .select('id, name, contact_email, created_at, is_vendor, has_vendor_stock, kind')
        .order('created_at', { ascending: false }),
      supabase
        .from('rental_managers')
        .select('id, name, email, user_id, rental_company_id, rental_companies(name)')
        .order('created_at', { ascending: false }),
      supabase
        .from('planners')
        .select('id, name, email, user_id, planner_code, created_at')
        .order('created_at', { ascending: false }),
    ])

  // One entry per login (a planner who is also a vendor shares one login), labelled with every role it has.
  const byUser = new Map<string, { name: string; email: string; roles: string[] }>()
  const addLogin = (userId: string | null, name: string, email: string, roleLabel: string) => {
    if (!userId) return
    const e = byUser.get(userId) ?? { name, email, roles: [] }
    if (!e.roles.includes(roleLabel)) e.roles.push(roleLabel)
    byUser.set(userId, e)
  }
  for (const p of planners ?? []) addLogin(p.user_id, p.name, p.email, t('planner'))
  for (const m of venueManagers ?? []) addLogin(m.user_id, m.name, m.email, t('venueManager'))
  for (const m of rentalManagers ?? []) addLogin(m.user_id, m.name, m.email, t('rentalManagerVendor'))
  const vendorRows: VendorAccessRow[] = (rentalCompanies ?? [])
    .map((rc) => ({
      id: rc.id as string,
      name: rc.name as string,
      logins: (rentalManagers ?? []).filter((m) => m.rental_company_id === rc.id).map((m) => `${m.name} — ${m.email}`),
      isVendor: rc.is_vendor as boolean,
      hasVendorStock: rc.has_vendor_stock as boolean,
      kind: (rc.kind as string) === 'rental' ? ('rental' as const) : ('vendor' as const),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const resettable: ResettableAccount[] = [...byUser.entries()]
    .map(([userId, e]) => ({ userId, label: `${e.name} — ${e.email} (${e.roles.join(' + ')})` }))
    .sort((a, b) => a.label.localeCompare(b.label))

  // Admin-only: lookups on a public RSVP page that handed back someone's saved dietary text (no text is stored here).
  const { data: prefillLog } = await supabase
    .from('rsvp_prefill_log')
    .select('id, created_at, visitor_hash, projects(couple_names), guests(name)')
    .order('created_at', { ascending: false })
    .limit(200)
  const prefillRows = (prefillLog ?? []) as unknown as {
    id: number
    created_at: string
    visitor_hash: string | null
    projects: { couple_names: string | null } | null
    guests: { name: string } | null
  }[]

  const rm = rentalManagers ?? []
  const pl = planners ?? []

  const accountsTab = (
    <>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <CreateAccountForm venues={venues ?? []} rentalCompanies={rentalCompanies ?? []} />
        <ResetPasswordForm accounts={resettable} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <DirectoryList
          title={t('plannersCount', { count: pl.length })}
          empty={t('noPlannersYet')}
          rows={pl.map((p) => ({ id: p.id, primary: p.name, secondary: p.email, side: p.planner_code ?? '', mono: true }))}
        />
        <DirectoryList
          title={t('venueManagersCount', { count: venueManagers?.length ?? 0 })}
          empty={t('noVenueManagersYet')}
          rows={(venueManagers ?? []).map((vm) => ({ id: vm.id, primary: vm.name, secondary: vm.email, side: (vm.venues as unknown as { name: string } | null)?.name ?? '—' }))}
        />
        <DirectoryList
          title={t('rentalManagersCount', { count: rm.length })}
          empty={t('noRentalManagersYet')}
          rows={rm.map((m) => ({ id: m.id, primary: m.name, secondary: m.email, side: (m.rental_companies as unknown as { name: string } | null)?.name ?? '—' }))}
        />
      </div>
    </>
  )

  const venuesTab = (
    <>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <CreateVenueForm />
        <CreateRentalCompanyForm />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <DirectoryList
          title={t('venuesCount', { count: venues?.length ?? 0 })}
          empty={t('noVenuesYet')}
          rows={(venues ?? []).map((v) => ({ id: v.id, primary: v.name, side: v.max_capacity_persons != null ? t('maxSuffix', { count: v.max_capacity_persons }) : '—', control: <VenueTimezoneSelect venueId={v.id} timezone={v.timezone ?? 'Europe/Madrid'} /> }))}
        />
        <DirectoryList
          title={t('rentalCompaniesCount', { count: rentalCompanies?.length ?? 0 })}
          empty={t('noRentalCompaniesYet')}
          rows={(rentalCompanies ?? []).map((rc) => ({ id: rc.id, primary: rc.name, side: rc.contact_email ?? '—' }))}
        />
      </div>
    </>
  )

  const accessTab = (
    <>
      <VendorAccessList key={vendorRows.map((r) => `${r.id}${r.isVendor}${r.hasVendorStock}`).join()} rows={vendorRows} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <AddVendorRoleForm
          planners={pl.filter((p) => !rm.some((m) => m.user_id === p.user_id)).map((p) => ({ id: p.id, name: p.name, email: p.email }))}
          vendorUserNames={pl.filter((p) => rm.some((m) => m.user_id === p.user_id)).map((p) => p.name)}
        />
        <AddPlannerRoleForm
          vendors={rm
            .filter((m) => !pl.some((p) => p.user_id === m.user_id))
            .map((m) => ({
              id: m.id as string,
              name: m.name as string,
              email: m.email as string | null,
              company: (m.rental_companies as unknown as { name: string } | null)?.name ?? '',
            }))}
          plannerNames={rm.filter((m) => pl.some((p) => p.user_id === m.user_id)).map((m) => m.name as string)}
        />
      </div>
    </>
  )

  const rsvpLogTab = (
    <section>
      <h2 className="mb-1 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('rsvpLogTitle', { count: prefillRows.length })}</h2>
      <p className="mb-2 text-xs text-gray-500">{t('rsvpLogHelp')}</p>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="text-[11px] uppercase tracking-wide text-gray-400">
            <tr>
              <th className="px-4 py-2 font-medium">{t('rsvpLogTime')}</th>
              <th className="px-4 py-2 font-medium">{t('rsvpLogProject')}</th>
              <th className="px-4 py-2 font-medium">{t('rsvpLogGuest')}</th>
              <th className="px-4 py-2 font-medium">{t('rsvpLogVisitor')}</th>
            </tr>
          </thead>
          <tbody>
            {prefillRows.map((r) => (
              <tr key={r.id} className="border-t border-gray-100">
                <td className="whitespace-nowrap px-4 py-2 text-gray-700">{r.created_at.slice(0, 16).replace('T', ' ')} UTC</td>
                <td className="px-4 py-2 text-gray-900">{r.projects?.couple_names ?? '—'}</td>
                <td className="px-4 py-2 text-gray-900">{r.guests?.name ?? '—'}</td>
                <td className="px-4 py-2 font-mono text-xs text-gray-400">{r.visitor_hash?.slice(0, 10) ?? '—'}</td>
              </tr>
            ))}
            {prefillRows.length === 0 && <tr><td colSpan={4} className="px-4 py-2.5 text-gray-400">{t('rsvpLogEmpty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )

  return (
    <main className="px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-5xl 3xl:max-w-[88rem] space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold text-gray-900">{t('administration')}</h1>
            <p className="mt-0.5 text-sm text-gray-500">
              {t.rich('loggedInAs', { email: user?.email ?? '', b: (c) => <span className="font-medium text-gray-900">{c}</span> })}
            </p>
          </div>
          <SignOutButton />
        </div>

        <AdminTabs
          tabs={[
            { key: 'accounts', label: t('tabAccounts'), content: accountsTab },
            { key: 'venues', label: t('tabVenues'), content: venuesTab },
            { key: 'access', label: t('tabAccess'), content: accessTab },
            { key: 'rsvplog', label: t('tabRsvpLog'), content: rsvpLogTab },
          ]}
        />
      </div>
    </main>
  )
}

type DirectoryRow = { id: string; primary: string; secondary?: string | null; side: string; mono?: boolean; control?: React.ReactNode }

/** A read-only list: who or what exists, with one detail on the right. */
function DirectoryList({ title, empty, rows }: { title: string; empty: string; rows: DirectoryRow[] }) {
  return (
    <section>
      <h2 className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">{title}</h2>
      <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
            <div className="min-w-0">
              <p className="truncate text-gray-900">{r.primary}</p>
              {r.secondary && <p className="truncate text-xs text-gray-400">{r.secondary}</p>}
            </div>
            <span className="flex shrink-0 items-center gap-3">
              {r.control}
              <span className={`text-xs text-gray-400 ${r.mono ? 'font-mono' : ''}`}>{r.side}</span>
            </span>
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-2.5 text-sm text-gray-400">{empty}</li>}
      </ul>
    </section>
  )
}
