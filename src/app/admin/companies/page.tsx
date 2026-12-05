import { getTranslations } from 'next-intl/server'
import { CreateRentalCompanyForm } from '../CreateRentalCompanyForm'
import { DirectoryList, AdminTitle } from '../DirectoryList'
import { loadAdminDirectory } from '../adminData'
import { DeleteCompanyButton } from '../DeleteDialogs'

export default async function AdminCompaniesPage() {
  const t = await getTranslations('Admin')
  const { rentalCompanies } = await loadAdminDirectory()

  return (
    <div className="mx-auto max-w-6xl space-y-6 3xl:max-w-[88rem]">
      <AdminTitle>{t('sideCompanies')}</AdminTitle>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <CreateRentalCompanyForm />
        <DirectoryList
          title={t('rentalCompaniesCount', { count: rentalCompanies.length })}
          empty={t('noRentalCompaniesYet')}
          rows={rentalCompanies.map((rc) => ({ id: rc.id, primary: rc.name, side: rc.contact_email ?? '—', control: <DeleteCompanyButton companyId={rc.id} label={rc.name} /> }))}
        />
      </div>
    </div>
  )
}
