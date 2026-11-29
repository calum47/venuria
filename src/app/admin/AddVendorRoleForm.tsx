'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { addVendorRole } from './actions'
import { useTranslations } from 'next-intl'
import { card, field, labelCls, hintCls, primary, heading, Feedback, InfoNote } from './adminUi'

type Planner = { id: string; name: string; email: string | null }

export function AddVendorRoleForm({ planners, vendorUserNames }: { planners: Planner[]; vendorUserNames: string[] }) {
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
    const result = await addVendorRole(formData)
    setIsLoading(false)
    if (result?.error) {
      setError(result.error)
      return
    }
    setSuccess(t('doneThatLoginNowHas'))
    formRef.current?.reset()
    router.refresh()
  }

  return (
    <form ref={formRef} action={handleSubmit} className={`${card} space-y-3`}>
      <div className="space-y-1">
        <h2 className={heading}>{t('makeAPlannerAlsoA')}</h2>
        <InfoNote label={t('howItWorks')}><p>{t('makeVendorHelp')}</p></InfoNote>
        {vendorUserNames.length > 0 && <p className={hintCls}>{t('alreadyVendors', { names: vendorUserNames.join(', ') })}</p>}
      </div>
      <Feedback error={error} success={success} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className={labelCls}>{t('planner2')}</label>
          <select name="plannerId" required defaultValue="" className={field}>
            <option value="" disabled>{t('selectAPlanner')}</option>
            {planners.map((p) => (
              <option key={p.id} value={p.id}>{p.name}{p.email ? ` — ${p.email}` : ''}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <label className={labelCls}>{t('vendorCompanyName')}</label>
          <input name="companyName" required className={field} />
        </div>
      </div>
      <div className="flex justify-end">
        <button type="submit" disabled={isLoading} className={primary}>{isLoading ? tc('saving') : t('makeVendor')}</button>
      </div>
    </form>
  )
}
