import Link from 'next/link'
import { SignOutButton } from '@/components/auth/SignOutButton'
import { Rings } from '@/components/brand/Rings'

/** Header for the venue manager's pages: same look as the planner and vendor headers. */
export default function VenueHeader({ venueName }: { venueName: string | null }) {
  return (
    <header className="border-b border-brand-100 bg-white">
      <div className="mx-auto flex h-14 max-w-5xl 3xl:max-w-[100rem] items-center gap-3 px-4 sm:px-6">
        <Link href="/venue" className="flex items-center gap-2 text-gray-900" aria-label="Venuria">
          <Rings className="h-5 w-7 text-brand-500" />
          <span className="font-serif text-2xl font-semibold leading-none tracking-tight">Venuria</span>
        </Link>
        <div className="ml-auto flex items-center gap-3">
          {venueName && <span className="hidden text-sm text-gray-500 sm:block">{venueName}</span>}
          <SignOutButton />
        </div>
      </div>
    </header>
  )
}
