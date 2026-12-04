import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getVendorContext, vendorHome } from '@/lib/supabase/vendorContext'
import { SignOutButton } from '@/components/auth/SignOutButton'

/** The vendor side's entry: a rental company opens on Furniture, a vendor on Stock (vendorHome). */
export default async function RentalPage() {
  const t = await getTranslations('Rental')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return (
      <main className="min-h-screen bg-gray-50 p-8">
        <p className="text-sm text-gray-500">{t('notSignedIn')}</p>
      </main>
    )
  }

  const ctx = await getVendorContext(supabase)
  if (ctx) redirect(vendorHome(ctx))

  // No company, or the admin switched the Vendor tag off (hide only: nothing is deleted).
  const { data: rm } = await supabase.from('rental_managers').select('rental_company_id').eq('user_id', user.id).maybeSingle()
  return (
    <main className="min-h-screen bg-gray-50 p-8">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
        <p className="text-sm text-gray-500">{rm ? t('vendorAccessOff') : t('noRentalCompanyIsLinked')}</p>
        <SignOutButton />
      </div>
    </main>
  )
}
