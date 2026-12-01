'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createVenue } from './actions'
import { useTimezoneOptions } from '@/lib/timezones'
import { useTranslations } from 'next-intl'
import { card, field, labelCls, hintCls, primary, heading, Feedback } from './adminUi'

export function CreateVenueForm() {
  const t = useTranslations('Admin')
  const tc = useTranslations('Common')
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const timezones = useTimezoneOptions()

  const handleSubmit = async (formData: FormData) => {
    setError(null)
    setSuccess(null)
    setIsLoading(true)

    const result = await createVenue(formData)
    setIsLoading(false)

    if (result?.error) {
      setError(result.error)
      return
    }

    setSuccess(t('venueCreatedAssignItA'))
    formRef.current?.reset()
    router.refresh()
  }

  return (
    <form ref={formRef} action={handleSubmit} className={`${card} space-y-3`}>
      <div>
        <h2 className={heading}>{t('createVenue')}</h2>
        <p className={`mt-0.5 ${hintCls}`}>{t('thePropertyItselfNoLogin')}</p>
      </div>
      <Feedback error={error} success={success} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[10rem] flex-1 space-y-1">
          <label className={labelCls}>{t('venueName')}</label>
          <input name="name" required className={field} />
        </div>
        <div className="w-40 space-y-1">
          <label className={labelCls}>{t('maxCapacityPersons')}</label>
          <input name="maxCapacityPersons" type="number" className={field} />
        </div>
        <div className="w-48 space-y-1">
          <label className={labelCls}>{t('timezone')}</label>
          <select name="timezone" defaultValue="Europe/Madrid" className={field}>
            {timezones.map((z) => <option key={z} value={z}>{z}</option>)}
          </select>
        </div>
        <button type="submit" disabled={isLoading} className={primary}>{isLoading ? tc('creating') : t('createVenue')}</button>
      </div>
    </form>
  )
}
