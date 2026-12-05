import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getPlannerContext } from '@/lib/supabase/plannerContext'
import VendorDetail from '../VendorDetail'

/** One vendor as a full page (phones, and "Open full page" from the Vendors list). */
export default async function VendorPage({ params, searchParams }: { params: Promise<{ vendorId: string }>; searchParams: Promise<{ new?: string }> }) {
  const { vendorId } = await params
  const { new: isNew } = await searchParams
  const supabase = await createClient()
  const ctx = await getPlannerContext(supabase)
  if (!ctx) redirect('/planner')
  const detail = await VendorDetail({ vendorId, ctx, startEditing: isNew === '1' })
  if (!detail) notFound()

  return (
    <main className="px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl 3xl:max-w-[100rem]">{detail}</div>
    </main>
  )
}
