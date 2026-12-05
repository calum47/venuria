import { getTranslations } from 'next-intl/server'
import { CreateAccountForm } from '../CreateAccountForm'
import { ResetPasswordForm, type ResettableAccount } from '../ResetPasswordForm'
import { DirectoryList, AdminTitle } from '../DirectoryList'
import { loadAdminDirectory } from '../adminData'
import { DeleteAccountButton } from '../DeleteDialogs'

export default async function AdminAccountsPage() {
  const t = await getTranslations('Admin')
  const { venues, venueManagers, rentalCompanies, rentalManagers, planners } = await loadAdminDirectory()

  // One entry per login (a planner who is also a vendor shares one login), labelled with every role it has.
  const byUser = new Map<string, { name: string; email: string; roles: string[] }>()
  const addLogin = (userId: string | null, name: string, email: string, roleLabel: string) => {
    if (!userId) return
    const e = byUser.get(userId) ?? { name, email, roles: [] }
    if (!e.roles.includes(roleLabel)) e.roles.push(roleLabel)
    byUser.set(userId, e)
  }
  for (const p of planners) addLogin(p.user_id, p.name, p.email, t('planner'))
  for (const m of venueManagers) addLogin(m.user_id, m.name, m.email, t('venueManager'))
  for (const m of rentalManagers) addLogin(m.user_id, m.name, m.email, t('rentalManagerVendor'))
  const resettable: ResettableAccount[] = [...byUser.entries()]
    .map(([userId, e]) => ({ userId, label: `${e.name} — ${e.email} (${e.roles.join(' + ')})` }))
    .sort((a, b) => a.label.localeCompare(b.label))

  return (
    <div className="mx-auto max-w-6xl space-y-6 3xl:max-w-[88rem]">
      <AdminTitle>{t('sideAccounts')}</AdminTitle>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <CreateAccountForm venues={venues} rentalCompanies={rentalCompanies} />
        <ResetPasswordForm accounts={resettable} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <DirectoryList
          title={t('plannersCount', { count: planners.length })}
          empty={t('noPlannersYet')}
          rows={planners.map((p) => ({ id: p.id, primary: p.name, secondary: p.email, side: p.planner_code ?? '', mono: true, control: <DeleteAccountButton userId={p.user_id} label={p.name} /> }))}
        />
        <DirectoryList
          title={t('venueManagersCount', { count: venueManagers.length })}
          empty={t('noVenueManagersYet')}
          rows={venueManagers.map((vm) => ({ id: vm.id, primary: vm.name, secondary: vm.email, side: vm.venueName ?? '—', control: <DeleteAccountButton userId={vm.user_id} label={vm.name} /> }))}
        />
        <DirectoryList
          title={t('rentalManagersCount', { count: rentalManagers.length })}
          empty={t('noRentalManagersYet')}
          rows={rentalManagers.map((m) => ({ id: m.id, primary: m.name, secondary: m.email, side: m.companyName ?? '—', control: <DeleteAccountButton userId={m.user_id} label={m.name} /> }))}
        />
      </div>
    </div>
  )
}
