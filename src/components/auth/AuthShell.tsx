import { useTranslations } from 'next-intl'
import { Rings } from '@/components/brand/Rings'
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher'

/**
 * The frame of every sign-in page (login, team invite, couple password). Large screens: a plum brand panel on the
 * left (no photo) with the name, the page's line and what Venuria does; the form on the right. Phones: only the form,
 * with the brand above it.
 */
export default function AuthShell({ tagline, children }: { tagline: string; children: React.ReactNode }) {
  const t = useTranslations('Auth')
  const features = [t('feature1'), t('feature2'), t('feature3')]
  return (
    <main className="grid min-h-screen w-full bg-gray-50 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-800 to-brand-900 text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16" aria-hidden>
        {/* Two large outline rings as a quiet backdrop. */}
        <Rings className="pointer-events-none absolute -bottom-24 -right-28 h-[30rem] w-[42rem] text-white/[0.07]" />
        <Rings className="pointer-events-none absolute -left-40 -top-32 h-72 w-[26rem] text-white/[0.05]" />

        <div className="relative flex items-center gap-2.5">
          <Rings className="h-6 w-9 text-white/90" />
          <span className="font-serif text-2xl font-semibold">Venuria</span>
        </div>

        <div className="relative max-w-md">
          <p className="font-serif text-5xl font-semibold leading-tight xl:text-6xl">{tagline}</p>
          <span className="mt-6 block h-px w-16 bg-white/40" />
        </div>

        <ul className="relative space-y-3 text-sm text-white/80">
          {features.map((f) => (
            <li key={f} className="flex items-center gap-3">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-300" />
              {f}
            </li>
          ))}
        </ul>
      </div>

      <div className="flex min-h-screen flex-col bg-gradient-to-b from-brand-50 via-gray-50 to-gray-50 px-4 py-6 sm:px-8 lg:bg-none lg:bg-white">
        <div className="flex justify-end">
          <LanguageSwitcher />
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-sm">
            <div className="mb-8 text-center lg:hidden">
              <Rings className="mx-auto h-6 w-9 text-brand-500" />
              <p className="mt-3 font-serif text-3xl font-semibold text-gray-900">Venuria</p>
            </div>
            {children}
          </div>
        </div>
      </div>
    </main>
  )
}
