import Link from 'next/link'
import { getLocale, getTranslations } from 'next-intl/server'
import { INTL_TAG, type Locale } from '@/i18n/config'
import { formatMoney } from '@/lib/payments'
import { budgetFigures } from '@/lib/budget'
import { daysUntil, formatDateNoWeekday } from '@/lib/projectDates'
import { madridToday } from '@/lib/rsvp'
import { requireCouple, loadCoupleProject } from './data'
import CoupleLinks from './CoupleLinks'
import type { LinkItem } from '@/lib/projectLinks'
import { createClient } from '@/lib/supabase/server'
import GettingStarted from '@/components/onboarding/GettingStarted'
import { coupleGuide } from '@/lib/gettingStartedServer'
import { roleState } from '@/lib/gettingStarted'

type GuestRow = { id: string; rsvp_status: string | null; invitation_status: string | null; link_sent_at: string | null }
type PayRow = { amount: number; paid_at: string | null }
type SharedPay = { vendor_name: string; vendor_id: string | null; label: string; amount: number; due_date: string; paid_at: string | null; couple_proof_at: string | null }
type Block = { day_id: string; start_min: number; end_min: number }
type Day = { id: string; label: string; day_date: string | null }

/** Home: the wedding at a glance (date, venue, guests) with a way into every tab. Read-only. */
export default async function CoupleHomePage() {
  const { ctx, admin } = await requireCouple()
  const t = await getTranslations('CoupleArea')
  const locale = (await getLocale()) as Locale
  const project = await loadCoupleProject(admin, ctx.projectId)
  if (!project) return <p className="text-sm text-gray-500">{t('noProject')}</p>

  const [guestsRes, seatsRes, allPaysRes, sharedPaysRes, docsRes, daysRes, blocksRes, vendorsRes, linksRes] = await Promise.all([
    admin.from('guests').select('id, rsvp_status, invitation_status, link_sent_at').eq('project_id', ctx.projectId),
    admin.from('seat_assignments').select('guest_id').eq('project_id', ctx.projectId),
    admin.from('project_payments').select('amount, paid_at').eq('project_id', ctx.projectId),
    admin.from('project_payments').select('vendor_name, vendor_id, label, amount, due_date, paid_at, couple_proof_at').eq('project_id', ctx.projectId).eq('visible_to_couple', true).order('due_date'),
    admin.from('project_documents').select('version_group_id').eq('project_id', ctx.projectId).eq('visible_to_couple', true),
    admin.from('project_days').select('id, label, day_date, position').eq('project_id', ctx.projectId).order('position'),
    admin.from('timetable_blocks').select('day_id, start_min, end_min').eq('project_id', ctx.projectId),
    admin.from('team_vendors').select('id, name').eq('team_id', project.teamId),
    // Only links the planner shared; the password itself is fetched on "show" / "copy".
    admin.from('project_links').select('id, label, url, password_cipher').eq('project_id', ctx.projectId).eq('shared_with_couple', true).order('position').order('created_at'),
  ])
  const links: LinkItem[] = ((linksRes.data ?? []) as { id: string; label: string; url: string; password_cipher: string | null }[]).map((r) => ({
    id: r.id, label: r.label, url: r.url, shared: true, hasPassword: r.password_cipher !== null,
  }))

  const { data: { user } } = await (await createClient()).auth.getUser()
  const guide = roleState(user?.user_metadata, 'couple')
  const guideSteps = guide.hidden ? [] : await coupleGuide(admin, ctx.projectId, guide)

  const money = (n: number) => formatMoney(n, project.currency, locale)
  const today = madridToday()

  // ── Guests: people the couple turned down are not counted anywhere. ──
  const guests = ((guestsRes.data ?? []) as GuestRow[]).filter((g) => g.invitation_status !== 'rejected')
  const coming = guests.filter((g) => g.rsvp_status === 'attending').length
  const maybe = guests.filter((g) => g.rsvp_status === 'maybe').length
  const declined = guests.filter((g) => g.rsvp_status === 'declined').length
  const noAnswer = guests.length - coming - maybe - declined
  const linkSent = guests.filter((g) => g.link_sent_at).length
  // Same people the Seating page offers a seat to.
  const seatable = new Set(guests.filter((g) => g.rsvp_status !== 'declined').map((g) => g.id))
  const seated = new Set(((seatsRes.data ?? []) as { guest_id: string }[]).map((s) => s.guest_id).filter((id) => seatable.has(id))).size

  // ── Budget: true totals, including payments not shared with the couple (decided 1 Dec 2026, option B). ──
  const figures = budgetFigures(project.budgetTotal, ((allPaysRes.data ?? []) as PayRow[]).map((p) => ({ amount: Number(p.amount), paid_at: p.paid_at, vendor_id: null })))

  // ── Payments & documents: only what the planner shared. ──
  const vendorName = new Map(((vendorsRes.data ?? []) as { id: string; name: string }[]).map((v) => [v.id, v.name]))
  const shared = (sharedPaysRes.data ?? []) as SharedPay[]
  const next = shared.find((p) => !p.paid_at)
  const docCount = new Set(((docsRes.data ?? []) as { version_group_id: string }[]).map((d) => d.version_group_id)).size

  // ── Timetable: the first day that has anything on it. ──
  const days = (daysRes.data ?? []) as Day[]
  const blocks = (blocksRes.data ?? []) as Block[]
  const firstDay = days.find((d) => blocks.some((b) => b.day_id === d.id))
  const dayBlocks = firstDay ? blocks.filter((b) => b.day_id === firstDay.id) : []
  const clock = (min: number) => {
    const m = ((min % 1440) + 1440) % 1440
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}${min >= 1440 ? ' (+1)' : ''}`
  }

  // ── Date and countdown. ──
  const longDate = project.eventDate
    ? new Date(`${project.eventDate}T00:00:00Z`).toLocaleDateString(INTL_TAG[locale], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    : null
  const left = project.eventDate ? daysUntil(project.eventDate, today) : null

  const pct = (part: number, whole: number) => (whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0)
  const segments = [
    { key: 'coming', n: coming, bar: 'bg-brand-500', dot: 'bg-brand-500' },
    { key: 'maybe', n: maybe, bar: 'bg-brand-300', dot: 'bg-brand-300' },
    { key: 'notComing', n: declined, bar: 'bg-gray-400', dot: 'bg-gray-400' },
    { key: 'noAnswer', n: noAnswer, bar: 'bg-gray-200', dot: 'bg-gray-200' },
  ] as const

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="rounded-3xl border border-brand-100 bg-gradient-to-b from-brand-50 to-white px-6 py-10 text-center sm:py-12">
        <p className="text-xs uppercase tracking-[0.25em] text-brand-700">{t('homeEyebrow')}</p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight text-gray-900 sm:text-5xl">{project.coupleNames || t('menu')}</h1>
        <p className="mt-3 text-gray-600">
          {longDate ? <span className="capitalize">{longDate}</span> : t('dateTbc')}
          {project.venueName && (
            <>
              <span className="mx-2 text-brand-300">·</span>
              {project.venueName}
            </>
          )}
        </p>
        {left !== null && left >= 0 && (
          <p className="mt-6">
            {left === 0 ? (
              <span className="font-serif text-3xl text-brand-800">{t('todayIsTheDay')}</span>
            ) : (
              <>
                <span className="block font-serif font-semibold text-6xl tabular-nums lining-nums leading-none text-brand-800">{left}</span>
                <span className="mt-1 block text-sm text-gray-500">{t('daysToGo', { count: left })}</span>
              </>
            )}
          </p>
        )}
      </section>

      {guideSteps.length > 0 && <GettingStarted role="couple" steps={guideSteps} initial={guide} />}

      {/* Guests */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-serif text-2xl text-gray-900">{t('tabGuests')}</h2>
          <p className="text-sm text-gray-500">{t('invitedTotal', { count: guests.length })}</p>
        </div>
        {guests.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">{t('noGuests')}</p>
        ) : (
          <>
            <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
              {segments.map((s) => (s.n > 0 ? <span key={s.key} className={s.bar} style={{ width: `${(s.n / guests.length) * 100}%` }} /> : null))}
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {segments.map((s) => (
                <div key={s.key}>
                  <dt className="flex items-center gap-1.5 text-xs text-gray-500">
                    <span className={`inline-block h-2 w-2 rounded-full ${s.dot}`} />
                    {t(s.key)}
                  </dt>
                  <dd className="mt-0.5 font-serif font-semibold text-3xl tabular-nums lining-nums text-gray-900">{s.n}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
          <p className="text-sm text-gray-500">{t('linkSentOf', { sent: linkSent, total: guests.length })}</p>
          <Link href="/client/guests" className="rounded-full bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700">
            {t('openGuestList')} →
          </Link>
        </div>
      </section>

      {/* The other tabs */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Tile href="/client/seating" title={t('tabSeating')} open={t('open')}>
          <p className="text-sm text-gray-700">{t('seatedOf', { seated, total: seatable.size })}</p>
          <Bar value={pct(seated, seatable.size)} />
        </Tile>

        <Tile href="/client/timetable" title={t('tabTimetable')} open={t('open')}>
          {firstDay ? (
            <>
              <p className="text-sm text-gray-700">
                {firstDay.label}
                {firstDay.day_date && <span className="text-gray-500"> · {formatDateNoWeekday(firstDay.day_date, locale)}</span>}
              </p>
              <p className="mt-1 text-sm tabular-nums text-gray-500">
                {t('timetableSummary', {
                  count: dayBlocks.length,
                  from: clock(Math.min(...dayBlocks.map((b) => b.start_min))),
                  to: clock(Math.max(...dayBlocks.map((b) => b.end_min))),
                })}
              </p>
            </>
          ) : (
            <p className="text-sm text-gray-500">{t('noTimetable')}</p>
          )}
        </Tile>

        <Tile href="/client/budget" title={t('tabBudget')} open={t('open')}>
          {project.budgetTotal !== null ? (
            <>
              <p className="text-sm text-gray-700">{t('paidOf', { paid: money(figures.paid), total: money(project.budgetTotal) })}</p>
              <Bar value={pct(figures.paid, project.budgetTotal)} />
              <p className="mt-2 text-xs text-gray-500">{t('plannedAmount', { amount: money(figures.planned) })}</p>
            </>
          ) : (
            <p className="text-sm text-gray-700">{t('paidAndPlanned', { paid: money(figures.paid), planned: money(figures.planned) })}</p>
          )}
        </Tile>

        <Tile href="/client/documents" title={t('tabDocuments')} open={t('open')}>
          {next ? (
            <>
              <p className="text-xs uppercase tracking-wide text-gray-500">{t('nextPayment')}</p>
              <p className="mt-1 text-sm text-gray-900">
                {(next.vendor_id ? vendorName.get(next.vendor_id) : undefined) ?? next.vendor_name} — {next.label}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm tabular-nums text-gray-700">
                {money(Number(next.amount))}
                <span className="text-gray-500">{t('dueOn', { date: formatDateNoWeekday(next.due_date, locale) })}</span>
                {next.couple_proof_at ? (
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">{t('proofSentShort')}</span>
                ) : next.due_date < today ? (
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] text-red-700">{t('overdue')}</span>
                ) : null}
              </p>
            </>
          ) : (
            <p className="text-sm text-gray-500">{shared.length ? t('allPaid') : t('noSharedPayments')}</p>
          )}
          <p className="mt-2 text-xs text-gray-500">{t('docsShared', { count: docCount })}</p>
        </Tile>
      </div>

      {links.length > 0 && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <h2 className="font-serif text-2xl text-gray-900">{t('linksTitle')}</h2>
          <CoupleLinks links={links} />
        </section>
      )}
    </div>
  )
}

function Tile({ href, title, open, children }: { href: string; title: string; open: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="group flex flex-col rounded-2xl border border-gray-200 bg-white p-5 transition hover:border-brand-200 hover:shadow-sm">
      <h2 className="font-serif text-xl text-gray-900">{title}</h2>
      <div className="mt-2 flex-1">{children}</div>
      <span className="mt-4 text-sm font-medium text-brand-700 group-hover:text-brand-800">{open} →</span>
    </Link>
  )
}

function Bar({ value }: { value: number }) {
  return (
    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden>
      <span className="block h-full rounded-full bg-brand-500" style={{ width: `${value}%` }} />
    </div>
  )
}
