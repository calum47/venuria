'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

import { useTranslations } from 'next-intl'
import { card, field, labelCls, hintCls, primary, heading, Feedback } from './adminUi'

type Venue = { id: string; name: string }
type RentalCompany = { id: string; name: string }

export function CreateAccountForm({ venues, rentalCompanies }: { venues: Venue[]; rentalCompanies: RentalCompany[] }) {
  const t = useTranslations('Admin')
  const tc = useTranslations('Common')
  const tp = useTranslations('Password')
  const router = useRouter()
  const [targetRole, setTargetRole] = useState<'venue_manager' | 'rental_manager' | 'planner'>('venue_manager')
  const [venueId, setVenueId] = useState('')
  const [rentalCompanyId, setRentalCompanyId] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const roleLabel =
    targetRole === 'venue_manager' ? t('venueManager2') : targetRole === 'rental_manager' ? t('rentalManager') : t('planner2')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    setIsLoading(true)

    const res = await fetch('/api/admin/create-account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetRole,
        name,
        email,
        password,
        venueId: targetRole === 'venue_manager' ? venueId : undefined,
        rentalCompanyId: targetRole === 'rental_manager' ? rentalCompanyId : undefined,
      }),
    })

    const data = await res.json()
    setIsLoading(false)

    if (!res.ok) {
      setError(data.error ?? t('somethingWentWrong'))
      return
    }

    setSuccess(t('roleAccountCreatedShareThe', { role: roleLabel }))
    setName('')
    setEmail('')
    setPassword('')
    setVenueId('')
    setRentalCompanyId('')
    router.refresh()
  }

  const pill = (on: boolean) => `rounded-full border px-3 py-1 text-xs ${on ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-gray-200 bg-white text-gray-500 hover:bg-gray-50'}`

  return (
    <form onSubmit={handleSubmit} className={`${card} space-y-4`}>
      <h2 className={heading}>{t('createLoginAccount')}</h2>

      <Feedback error={error} success={success} />

      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={targetRole === 'venue_manager'} onClick={() => setTargetRole('venue_manager')} className={pill(targetRole === 'venue_manager')}>{t('venueManager3')}</button>
        <button type="button" aria-pressed={targetRole === 'rental_manager'} onClick={() => setTargetRole('rental_manager')} className={pill(targetRole === 'rental_manager')}>{t('rentalManager2')}</button>
        <button type="button" aria-pressed={targetRole === 'planner'} onClick={() => setTargetRole('planner')} className={pill(targetRole === 'planner')}>{t('planner2')}</button>
      </div>

      {targetRole === 'venue_manager' && (
        <div className="space-y-1">
          <label className={labelCls}>{tc('venue')}</label>
          <select required value={venueId} onChange={(e) => setVenueId(e.target.value)} className={field}>
            <option value="" disabled>{t('selectAVenue')}</option>
            {venues.map((v) => (
              <option key={v.id} value={v.id}>{v.name}</option>
            ))}
          </select>
          {venues.length === 0 && <p className="text-xs text-amber-600">{t('noVenuesCreatedYetCreate')}</p>}
        </div>
      )}

      {targetRole === 'rental_manager' && (
        <div className="space-y-1">
          <label className={labelCls}>{t('rentalCompany')}</label>
          <select required value={rentalCompanyId} onChange={(e) => setRentalCompanyId(e.target.value)} className={field}>
            <option value="" disabled>{t('selectARentalCompany')}</option>
            {rentalCompanies.map((rc) => (
              <option key={rc.id} value={rc.id}>{rc.name}</option>
            ))}
          </select>
          {rentalCompanies.length === 0 && <p className="text-xs text-amber-600">{t('noRentalCompaniesCreatedYet')}</p>}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className={labelCls}>{targetRole === 'planner' ? tc('name') : t('managerSName')}</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className={field} />
        </div>
        <div className="space-y-1">
          <label className={labelCls}>{t('loginEmail')}</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
        </div>
      </div>

      <div className="space-y-1">
        <label className={labelCls}>{t('temporaryPassword')}</label>
        {/* Plain text on purpose — you need to actually read this back to hand it to them */}
        <input type="text" required value={password} onChange={(e) => setPassword(e.target.value)} className={`${field} font-mono`} />
        <p className={hintCls}>{tp('hint')}</p>
      </div>

      <div className="flex justify-end">
        <button type="submit" disabled={isLoading} className={primary}>
          {isLoading ? tc('creating') : t('createRole', { role: roleLabel.toLowerCase() })}
        </button>
      </div>
    </form>
  )
}
