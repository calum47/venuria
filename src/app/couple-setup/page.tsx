import { getTranslations } from 'next-intl/server'
import { Rings } from '@/components/brand/Rings'
import { findCoupleByToken } from './actions'
import SetPasswordForm from './SetPasswordForm'

/** Public page behind the one-time link a planner gives the couple: they choose their password here. */
export default async function CoupleSetupPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams
  const t = await getTranslations('CoupleSetup')
  const value = typeof token === 'string' ? token : ''
  const account = value ? await findCoupleByToken(value) : null

  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-gradient-to-b from-brand-50 via-gray-50 to-gray-50 px-4 py-10">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-brand-100 bg-white p-8 shadow-md">
        <div className="text-center">
          <Rings className="mx-auto h-6 w-9 text-brand-500" />
          <h1 className="mt-3 font-serif text-3xl font-semibold text-gray-900">Venuria</h1>
        </div>
        {account ? (
          <SetPasswordForm token={value} username={account.username} />
        ) : (
          <p className="text-center text-sm text-gray-600">{t('linkInvalid')}</p>
        )}
      </div>
    </main>
  )
}
