import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { AdminTitle } from '../DirectoryList'

/** Lookups on a public RSVP page that handed back someone's saved dietary text (no text is stored here). */
export default async function AdminRsvpLookupsPage() {
  const t = await getTranslations('Admin')
  const supabase = await createClient()
  const { data } = await supabase
    .from('rsvp_prefill_log')
    .select('id, created_at, visitor_hash, projects(couple_names), guests(name)')
    .order('created_at', { ascending: false })
    .limit(200)
  const rows = (data ?? []) as unknown as {
    id: number
    created_at: string
    visitor_hash: string | null
    projects: { couple_names: string | null } | null
    guests: { name: string } | null
  }[]

  return (
    <div className="mx-auto max-w-6xl space-y-4 3xl:max-w-[88rem]">
      <div>
        <AdminTitle>{t('navRsvpLookups')}</AdminTitle>
        <p className="mt-1 text-sm text-gray-500">{t('rsvpLogHelp')}</p>
      </div>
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
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-gray-100">
                <td className="whitespace-nowrap px-4 py-2 text-gray-700">{r.created_at.slice(0, 16).replace('T', ' ')} UTC</td>
                <td className="px-4 py-2 text-gray-900">{r.projects?.couple_names ?? '—'}</td>
                <td className="px-4 py-2 text-gray-900">{r.guests?.name ?? '—'}</td>
                <td className="px-4 py-2 font-mono text-xs text-gray-400">{r.visitor_hash?.slice(0, 10) ?? '—'}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-2.5 text-gray-400">{t('rsvpLogEmpty')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
