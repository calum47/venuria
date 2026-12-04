import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { getVendorContext } from '@/lib/supabase/vendorContext'
import VendorShell from '@/components/vendor/VendorShell'
import VendorGuide from '@/components/vendor/VendorGuide'
import StockManager from '@/components/stock/StockManager'

/** Furniture to rent: how many of each catalogue item the company has. Planners' editor and summaries use these counts. */
export default async function VendorFurniturePage() {
  const t = await getTranslations('Rental')
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const ctx = await getVendorContext(supabase)
  if (!user || !ctx) redirect('/rental')
  if (!ctx.hasVendorStock) redirect('/rental/stock')

  return (
    <VendorShell ctx={ctx}>
      <main className="px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-5 3xl:max-w-[88rem]">
          <VendorGuide supabase={supabase} user={user} ctx={ctx} />
          <div>
            <h1 className="font-serif text-3xl font-semibold text-gray-900">{t('furnitureTitle')}</h1>
            <p className="mt-0.5 text-sm text-gray-500">{t('stockTablesChairsHelp')}</p>
          </div>
          <StockManager ownerType="rental_company" ownerId={ctx.companyId} />
        </div>
      </main>
    </VendorShell>
  )
}
