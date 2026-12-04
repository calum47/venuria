'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createRentalCompany } from './actions'
import { useTranslations } from 'next-intl'
import { card, field, labelCls, hintCls, primary, heading, Feedback } from './adminUi'

export function CreateRentalCompanyForm() {
  const t = useTranslations('Admin')
  const tc = useTranslations('Common')
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (formData: FormData) => {
    setError(null)
    setSuccess(null)
    setIsLoading(true)

    const result = await createRentalCompany(formData)
    setIsLoading(false)

    if (result?.error) {
      setError(result.error)
      return
    }

    setSuccess(t('rentalCompanyCreatedAssignIt'))
    formRef.current?.reset()
    router.refresh()
  }

  return (
    <form ref={formRef} action={handleSubmit} className={`${card} space-y-3`}>
      <div>
        <h2 className={heading}>{t('createRentalCompany')}</h2>
        <p className={`mt-0.5 ${hintCls}`}>{t('theCompanyItselfNoLogin')}</p>
      </div>
      <Feedback error={error} success={success} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[10rem] flex-1 space-y-1">
          <label className={labelCls}>{t('companyName')}</label>
          <input name="name" required className={field} />
        </div>
        <div className="min-w-[10rem] flex-1 space-y-1">
          <label className={labelCls}>{t('contactEmailOptional')}</label>
          <input name="contactEmail" type="email" className={field} />
        </div>
        <div className="min-w-[9rem] space-y-1">
          <label className={labelCls}>{t('companyType')}</label>
          <select name="kind" defaultValue="vendor" className={field}>
            <option value="vendor">{t('kindVendor')}</option>
            <option value="rental">{t('kindRental')}</option>
          </select>
        </div>
        <div className="min-w-[9rem] space-y-1">
          <label className={labelCls}>{t('furnitureToRentQuestion')}</label>
          <select name="hasFurniture" defaultValue="no" className={field}>
            <option value="no">{t('answerNo')}</option>
            <option value="yes">{t('answerYes')}</option>
          </select>
        </div>
        <button type="submit" disabled={isLoading} className={primary}>{isLoading ? tc('creating') : t('createRentalCompany')}</button>
      </div>
    </form>
  )
}
