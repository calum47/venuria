import { createClient } from '@/lib/supabase/server'
import AdminNav from './AdminNav'

/** Every /admin screen: top bar (Home, Venues, RSVP Lookups) and the side menu for creating and managing records. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <div className="theme-pro flex min-h-screen flex-col bg-gray-50">
      <AdminNav email={user?.email ?? ''}>{children}</AdminNav>
    </div>
  )
}
