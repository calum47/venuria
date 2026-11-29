'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { addPlannerRole } from './actions'
import { card, field, labelCls, hintCls, primary, heading, Feedback, InfoNote } from './adminUi'

type VendorLogin = { id: string; name: string; email: string | null; company: string }

export function AddPlannerRoleForm({ vendors, plannerNames }: { vendors: VendorLogin[]; plannerNames: string[] }) {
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
    const result = await addPlannerRole(formData)
    setIsLoading(false)
    if (result?.error) {
      setError(result.error)
      return
    }
    setSuccess(t('doneThatLoginIsNowAlsoAPlanner'))
    formRef.current?.reset()
    router.refresh()
  }

  return (
    <form ref={formRef} action={handleSubmit} className={`${card} space-y-3`}>
      <div className="space-y-1">
        <h2 className={heading}>{t('makeAVendorAlsoAPlanner')}</h2>
        <InfoNote label={t('howItWorks')}><p>{t('makePlannerHelp')}</p></InfoNote>
        {plannerNames.length > 0 && <p className={hintCls}>{t('alreadyPlanners', { names: plannerNames.join(', ') })}</p>}
      </div>
      <Feedback error={error} success={success} />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[12rem] flex-1 space-y-1">
          <label className={labelCls}>{t('vendorLogin')}</label>
          <select name="rentalManagerId" required defaultValue="" className={field}>
            <option value="" disabled>{t('selectAVendorLogin')}</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>{v.company} — {v.name}{v.email ? ` (${v.email})` : ''}</option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={isLoading || vendors.length === 0} className={primary}>{isLoading ? tc('saving') : t('makePlanner')}</button>
      </div>
    </form>
  )
}
