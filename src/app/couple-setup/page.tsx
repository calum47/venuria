import { getTranslations } from 'next-intl/server'
import AuthShell from '@/components/auth/AuthShell'
import { findCoupleByToken } from './actions'
import SetPasswordForm from './SetPasswordForm'

/** Public page behind the one-time link a planner gives the couple: they choose their password here. */
export default async function CoupleSetupPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams
  const t = await getTranslations('CoupleSetup')
  const value = typeof token === 'string' ? token : ''
  const account = value ? await findCoupleByToken(value) : null

  return (
    <AuthShell tagline={t('tagline')}>
      {account ? (
        <SetPasswordForm token={value} username={account.username} />
      ) : (
        <div className="space-y-2 text-center">
          <h1 className="font-serif text-3xl font-semibold text-gray-900">{t('linkInvalidTitle')}</h1>
          <p className="text-sm text-gray-600">{t('linkInvalid')}</p>
        </div>
      )}
    </AuthShell>
  )
}
