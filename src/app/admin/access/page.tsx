import { getTranslations } from 'next-intl/server'
import { AddVendorRoleForm } from '../AddVendorRoleForm'
import { AddPlannerRoleForm } from '../AddPlannerRoleForm'
import { VendorAccessList, type VendorAccessRow } from '../VendorAccessList'
import { AdminTitle } from '../DirectoryList'
import { loadAdminDirectory } from '../adminData'

export default async function AdminAccessPage() {
  const t = await getTranslations('Admin')
  const { rentalCompanies, rentalManagers: rm, planners: pl } = await loadAdminDirectory()

  const vendorRows: VendorAccessRow[] = rentalCompanies
    .map((rc) => ({
      id: rc.id as string,
      name: rc.name as string,
      logins: rm.filter((m) => m.rental_company_id === rc.id).map((m) => `${m.name} — ${m.email}`),
      isVendor: rc.is_vendor as boolean,
      hasVendorStock: rc.has_vendor_stock as boolean,
      kind: (rc.kind as string) === 'rental' ? ('rental' as const) : ('vendor' as const),
    }))
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <div className="mx-auto max-w-6xl space-y-6 3xl:max-w-[88rem]">
      <AdminTitle>{t('sideAccess')}</AdminTitle>
      <VendorAccessList key={vendorRows.map((r) => `${r.id}${r.isVendor}${r.hasVendorStock}`).join()} rows={vendorRows} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <AddVendorRoleForm
          planners={pl.filter((p) => !rm.some((m) => m.user_id === p.user_id)).map((p) => ({ id: p.id, name: p.name, email: p.email }))}
          vendorUserNames={pl.filter((p) => rm.some((m) => m.user_id === p.user_id)).map((p) => p.name)}
        />
        <AddPlannerRoleForm
          vendors={rm
            .filter((m) => !pl.some((p) => p.user_id === m.user_id))
            .map((m) => ({ id: m.id as string, name: m.name as string, email: m.email as string | null, company: m.companyName ?? '' }))}
          plannerNames={rm.filter((m) => pl.some((p) => p.user_id === m.user_id)).map((m) => m.name as string)}
        />
      </div>
    </div>
  )
}
