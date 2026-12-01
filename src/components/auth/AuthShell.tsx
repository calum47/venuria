import Image from 'next/image'
import { Rings } from '@/components/brand/Rings'
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher'

/**
 * The frame of every sign-in page (login, team invite, couple password): a photo with the brand on the left on
 * large screens, the form on the right. On phones only the form, with the brand above it.
 */
export default function AuthShell({ tagline, children }: { tagline: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen w-full bg-gray-50 lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:block" aria-hidden>
        <Image src="/landing/rsvp-hero.jpg" alt="" fill priority sizes="50vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-black/10" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <Rings className="h-7 w-11 text-white/90" />
          <p className="mt-4 font-serif text-5xl font-semibold">Venuria</p>
          <p className="mt-2 max-w-md text-base text-white/85">{tagline}</p>
        </div>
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
