import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { createClient } from '@/lib/supabase/server'
import { AdminTitle } from './DirectoryList'

// Supabase Free plan allowances (supabase.com/pricing, checked 5 Dec 2026). Update if the plan changes.
const DB_LIMIT = 500 * 1024 * 1024
const STORAGE_LIMIT = 1024 * 1024 * 1024

type Stats = {
  db_bytes: number
  buckets: { bucket: string; files: number; bytes: number }[]
  planners: number
  teams: number
  venues: number
  venues_unassigned: number
  companies: number
  couples: number
  projects: number
  projects_new_30d: number
  events_next_30d: number
  guests: number
  rsvp_7d: number
  users: number
  active_7d: number
}

function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(0, Math.round(n / 1024))} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}

export default async function AdminHomePage() {
  const t = await getTranslations('Admin')
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_dashboard_stats')
  const s = error ? null : (data as Stats | null)

  return (
    <div className="mx-auto max-w-6xl space-y-6 3xl:max-w-[88rem]">
      <AdminTitle>{t('homeTitle')}</AdminTitle>
      {!s ? (
        <p role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">{t('statsMissing')}</p>
      ) : (
        <>
          <section className="grid gap-5 lg:grid-cols-2">
            <UsageCard label={t('database')} used={s.db_bytes} limit={DB_LIMIT} t={t} />
            <UsageCard label={t('fileStorage')} used={s.buckets.reduce((a, b) => a + b.bytes, 0)} limit={STORAGE_LIMIT} t={t}>
              <ul className="mt-3 space-y-1 text-xs text-gray-500">
                {s.buckets
                  .filter((b) => b.files > 0)
                  .map((b) => (
                    <li key={b.bucket} className="flex justify-between gap-3">
                      <span className="truncate">{b.bucket}</span>
                      <span className="shrink-0 tabular-nums">
                        {formatBytes(b.bytes)} · {t('filesCount', { count: b.files })}
                      </span>
                    </li>
                  ))}
              </ul>
            </UsageCard>
          </section>

          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label={t('statActive7d')} value={s.active_7d} sub={t('statOfLogins', { count: s.users })} />
            <Stat label={t('statProjects')} value={s.projects} sub={t('statNew30d', { count: s.projects_new_30d })} />
            <Stat label={t('statEvents30d')} value={s.events_next_30d} />
            <Stat label={t('statGuests')} value={s.guests} sub={t('statRsvp7d', { count: s.rsvp_7d })} />
            <Stat label={t('statTeams')} value={s.teams} sub={t('statPlanners', { count: s.planners })} />
            <Stat label={t('statVenues')} value={s.venues} sub={t('statUnassigned', { count: s.venues_unassigned })} href={s.venues_unassigned > 0 ? '/admin/venues' : undefined} />
            <Stat label={t('statCompanies')} value={s.companies} />
            <Stat label={t('statCouples')} value={s.couples} />
          </section>
        </>
      )}
    </div>
  )
}

function UsageCard({
  label,
  used,
  limit,
  t,
  children,
}: {
  label: string
  used: number
  limit: number
  t: Awaited<ReturnType<typeof getTranslations<'Admin'>>>
  children?: React.ReactNode
}) {
  const pct = Math.min(100, Math.round((used / limit) * 100))
  const bar = pct >= 85 ? 'bg-red-500' : pct >= 65 ? 'bg-amber-500' : 'bg-brand-500'
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-xl font-semibold text-gray-900">{label}</h2>
        <span className="text-xs text-gray-400">{t('freePlan')}</span>
      </div>
      <p className="mt-2 text-sm text-gray-700 tabular-nums">{t('usedOfLimit', { used: formatBytes(used), limit: formatBytes(limit), pct })}</p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
        <div className={`h-full rounded-full ${bar}`} style={{ width: `${Math.max(pct, 1)}%` }} />
      </div>
      {children}
    </div>
  )
}

function Stat({ label, value, sub, href }: { label: string; value: number; sub?: string; href?: string }) {
  const body = (
    <>
      <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{label}</p>
      <p className="mt-1 font-serif text-3xl font-semibold text-gray-900 tabular-nums">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-500">{sub}</p>}
    </>
  )
  const cls = 'block rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm'
  return href ? (
    <Link href={href} className={`${cls} hover:border-brand-300`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  )
}
