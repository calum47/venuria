import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { Rings } from '@/components/brand/Rings'
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher'
import { DemoForm } from '@/components/landing/DemoForm'
import { LogoCarousel, type LogoItem } from '@/components/landing/LogoCarousel'
import { FloorPlanMock } from '@/components/landing/FloorPlanMock'
import { PaymentsMockup, RsvpMockup, SeatingMockup, TimetableMockup } from '@/components/landing/ProductMockups'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Landing')
  // Test page: keep it out of search engines until it replaces the root page.
  return { title: t('metaTitle'), description: t('metaDescription'), robots: { index: false, follow: false } }
}

const FEATURES = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8'] as const
const ROLES = ['rolePlanner', 'roleVenue', 'roleRental'] as const
const ITEMS = [1, 2, 3] as const
// Placeholder prices ("€XX" in the messages) — set real ones in the Landing messages when pricing is decided.
const PLANS = [
  { key: 'planPlanner', featured: true },
  { key: 'planVenue', featured: false },
  { key: 'planRental', featured: false },
] as const
// Placeholder slots until real logos are added (with each company's permission): see LogoCarousel.
const LOGOS: LogoItem[] = [
  { name: 'Planner', kind: 'planner' }, { name: 'Vendor', kind: 'vendor' }, { name: 'Planner', kind: 'planner' }, { name: 'Vendor', kind: 'vendor' },
  { name: 'Planner', kind: 'planner' }, { name: 'Vendor', kind: 'vendor' }, { name: 'Planner', kind: 'planner' }, { name: 'Vendor', kind: 'vendor' },
]
const FAQS = ['faq1', 'faq2', 'faq3', 'faq4', 'faq5'] as const

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  )
}
// One simple glyph per feature, in the same order as FEATURES.
const ICONS = [
  'M3 3h18v18H3zM3 9h18M9 21V9',
  'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  'M4 6h16v12H4zM4 7l8 6 8-6',
  'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h6',
  'M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4',
  'M12 7v5l3 2M12 21a9 9 0 100-18 9 9 0 000 18z',
  'M12 4v12M7 11l5 5 5-5M5 20h14',
]

export default async function LandingTestPage() {
  const t = await getTranslations('Landing')
  const btnPrimary =
    'inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500/40'
  const btnSecondary =
    'inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-medium text-gray-800 transition hover:border-brand-300 hover:text-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500/25'

  return (
    <div className="text-gray-900">
      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-gray-200/70 bg-gray-50/90 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/landing-test" className="flex items-center gap-2">
            <Rings className="h-5 w-7 text-brand-500" />
            <span className="font-serif text-2xl font-semibold">Venuria</span>
          </Link>
          <ul className="hidden items-center gap-6 text-sm text-gray-600 md:flex">
            <li><a href="#features" className="hover:text-brand-700">{t('navFeatures')}</a></li>
            <li><a href="#roles" className="hover:text-brand-700">{t('navRoles')}</a></li>
            <li><a href="#pricing" className="hover:text-brand-700">{t('navPricing')}</a></li>
            <li><a href="#faq" className="hover:text-brand-700">{t('navFaq')}</a></li>
          </ul>
          <div className="flex items-center gap-3">
            <LanguageSwitcher className="hidden sm:inline-flex" />
            <Link href="/login" className="text-sm font-medium text-gray-700 hover:text-brand-700">{t('navLogin')}</Link>
            <a href="#demo" className={`${btnPrimary} hidden sm:inline-flex`}>{t('navCta')}</a>
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="bg-gradient-to-b from-brand-50 via-gray-50 to-gray-50">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
            <div>
              <p className="text-xs font-medium uppercase tracking-widest text-brand-600">{t('heroEyebrow')}</p>
              <h1 className="mt-4 font-serif text-5xl font-semibold leading-tight md:text-5xl">{t('heroTitle')}</h1>
              <p className="mt-5 max-w-xl text-lg text-gray-600">{t('heroBody')}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#demo" className={btnPrimary}>{t('heroCta')}</a>
                <a href="#features" className={btnSecondary}>{t('heroSecondary')}</a>
              </div>
              <p className="mt-4 text-sm text-gray-500">{t('heroNote')}</p>
            </div>
            <FloorPlanMock title={t('mockTitle')} seated={t('mockSeated')} tables={t('mockTables')} />
          </div>
        </section>

        {/* Used by */}
        <section className="border-b border-gray-200 bg-white py-8">
          <p className="mb-5 text-center text-xs font-medium uppercase tracking-widest text-gray-500">{t('usedByTitle')}</p>
          <LogoCarousel items={LOGOS} placeholders={{ planner: t('usedByPlanner'), vendor: t('usedByVendor') }} />
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-16 md:py-24">
          <div className="max-w-2xl">
            <h2 className="font-serif text-4xl font-semibold">{t('featuresTitle')}</h2>
            <p className="mt-3 text-gray-600">{t('featuresBody')}</p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((k, i) => (
              <article key={k} className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                  <Icon d={ICONS[i]} />
                </span>
                <h3 className="mt-4 text-base font-semibold">{t(`${k}Title`)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{t(`${k}Body`)}</p>
              </article>
            ))}
          </div>
        </section>


        {/* Product showcase */}
        <section className="mx-auto max-w-6xl space-y-16 px-4 pb-16 md:space-y-24 md:pb-24">
          {([
            {
              k: 's1',
              visual: <SeatingMockup label={t('s1Title')} seatTitle={t('mockSeat', { n: 6 })} noGuest={t('mockNoGuest')} search={t('mockSearch')} names={['Anna Lopez', 'Marc Bosch', 'Pau Ribas', 'Clara Esteve']} addNew={t('mockAddNew')} guestName={t('mockGuestName')} add={t('mockAdd')} />,
            },
            {
              k: 's2',
              visual: (
                <RsvpMockup
                  label={t('s2Title')} invited={t('mockInvited')} names={t('mockCoupleNames')} venueDate={t('mockVenueDate')}
                  yes={t('mockYes')} no={t('mockNo')} programme={t('mockProgramme')}
                  days={[[t('mockDay1'), t('mockDay1Text')], [t('mockDay2'), t('mockDay2Text')], [t('mockDay3'), t('mockDay3Text')]]}
                  hotels={t('mockHotels')} hotelList={[['Hotel Mirador', t('mockMin')], ['Casa del Mar', t('mockMin2')]]} map={t('mockMap')}
                />
              ),
            },
            {
              k: 's3',
              visual: (
                <PaymentsMockup
                  label={t('s3Title')}
                  rows={[
                    { vendor: 'Casa Flora', kind: t('mockDepositKind'), amount: '\u20ac1,200', status: t('mockPaid'), paid: true },
                    { vendor: 'Catering Sol', kind: t('mockFirstKind'), amount: '\u20ac4,800', status: t('mockPaid'), paid: true },
                    { vendor: 'DJ Marea', kind: t('mockDepositKind'), amount: '\u20ac900', status: t('mockDueIn', { days: 6 }), paid: false },
                    { vendor: 'Rentals Norte', kind: t('mockFinalKind'), amount: '\u20ac650', status: t('mockDueIn', { days: 21 }), paid: false },
                  ]}
                />
              ),
            },
            {
              k: 's4',
              visual: (
                <TimetableMockup
                  label={t('s4Title')}
                  items={[
                    { time: '12:00', title: t('mockCeremony') },
                    { time: '13:30', title: t('mockCocktail') },
                    { time: '15:00', title: t('mockDinner'), vendor: 'Catering Sol' },
                    { time: '19:00', title: t('mockDanceParty'), vendor: 'DJ Marea' },
                  ]}
                />
              ),
            },
          ] as const).map(({ k, visual }, i) => (
            <div key={k} className="grid items-center gap-8 md:grid-cols-2 md:gap-14">
              <div className={i % 2 === 1 ? 'md:order-2' : ''}>
                <h3 className="font-serif text-3xl font-semibold">{t(`${k}Title`)}</h3>
                <p className="mt-3 leading-relaxed text-gray-600">{t(`${k}Body`)}</p>
              </div>
              <div className={i % 2 === 1 ? 'md:order-1' : ''}>{visual}</div>
            </div>
          ))}
        </section>

        {/* Roles */}
        <section id="roles" className="scroll-mt-20 border-y border-gray-200 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16 md:py-24">
            <div className="max-w-2xl">
              <h2 className="font-serif text-4xl font-semibold">{t('rolesTitle')}</h2>
              <p className="mt-3 text-gray-600">{t('rolesBody')}</p>
            </div>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {ROLES.map((key) => (
                <div key={key} className="rounded-xl bg-gray-50 p-6">
                  <h3 className="font-serif text-2xl font-semibold">{t(`${key}Title`)}</h3>
                  <p className="mt-2 text-sm text-gray-600">{t(`${key}Body`)}</p>
                  <ul className="mt-4 space-y-2 text-sm text-gray-700">
                    {ITEMS.map((i) => (
                      <li key={i} className="flex gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                        {t(`${key}${i}`)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="scroll-mt-20 mx-auto max-w-6xl px-4 py-16 md:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="font-serif text-4xl font-semibold">{t('pricingTitle')}</h2>
            <p className="mt-3 text-gray-600">{t('pricingBody')}</p>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {PLANS.map(({ key, featured }) => (
              <div
                key={key}
                className={`flex flex-col rounded-2xl border bg-white p-6 ${featured ? 'border-brand-400 shadow-lg' : 'border-gray-200 shadow-sm'}`}
              >
                {featured && (
                  <span className="mb-3 w-fit rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-medium text-brand-700">{t('popular')}</span>
                )}
                <h3 className="font-serif text-2xl font-semibold">{t(`${key}Name`)}</h3>
                <p className="mt-1 text-sm text-gray-500">{t(`${key}For`)}</p>
                <p className="mt-5">
                  <span className="font-serif text-4xl font-semibold">{t('priceTbc')}</span>
                  <span className="ml-1 text-sm text-gray-500">{t('perMonth')}</span>
                </p>
                <ul className="mt-5 flex-1 space-y-2 text-sm text-gray-700">
                  {ITEMS.map((i) => (
                    <li key={i} className="flex gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                      {t(`${key}${i}`)}
                    </li>
                  ))}
                </ul>
                <a href="#demo" className={`${featured ? btnPrimary : btnSecondary} mt-6`}>{t('planCta')}</a>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="scroll-mt-20 border-t border-gray-200 bg-white">
          <div className="mx-auto max-w-3xl px-4 py-16 md:py-24">
            <h2 className="text-center font-serif text-4xl font-semibold">{t('faqTitle')}</h2>
            <div className="mt-8 divide-y divide-gray-200 border-y border-gray-200">
              {FAQS.map((k) => (
                <details key={k} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-medium">
                    {t(`${k}Q`)}
                    <span aria-hidden="true" className="text-brand-600 transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">{t(`${k}A`)}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Request a demo */}
        <section id="demo" className="scroll-mt-20 bg-gradient-to-b from-brand-50 to-gray-50">
          <div className="mx-auto grid max-w-5xl items-start gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
            <div>
              <h2 className="font-serif text-4xl font-semibold">{t('ctaTitle')}</h2>
              <p className="mt-3 text-gray-600">{t('ctaBody')}</p>
              <p className="mt-6 text-sm text-gray-500">
                {t('loginPrompt')}{' '}
                <Link href="/login" className="font-medium text-brand-700 hover:underline">{t('loginLink')}</Link>
              </p>
            </div>
            <DemoForm />
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-gray-500 sm:flex-row">
          <div className="flex items-center gap-2">
            <Rings className="h-4 w-6 text-brand-500" />
            <span className="font-serif text-lg font-semibold text-gray-800">Venuria</span>
            <span className="hidden sm:inline">· {t('footerTagline')}</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-brand-700">{t('navLogin')}</Link>
            <LanguageSwitcher />
          </div>
          <p>© {new Date().getFullYear()} Venuria. {t('footerRights')}</p>
        </div>
      </footer>
    </div>
  )
}
