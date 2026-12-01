'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteProject } from '@/app/planner/projectDelete'
import { useTranslations } from 'next-intl'

/** "Danger zone" at the bottom of the project hub. Deleting is permanent and needs the title typed in. */
export default function DeleteProjectSection({ projectId, title }: { projectId: string; title: string }) {
  const t = useTranslations('Hub')
  const tc = useTranslations('Common')
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const matches = typed.trim().toLowerCase() === title.trim().toLowerCase()

  const submit = () => {
    setError(null)
    const fd = new FormData()
    fd.set('projectId', projectId)
    fd.set('confirm', typed)
    startTransition(async () => {
      const result = await deleteProject(fd)
      if (result.error) setError(result.error)
      else router.push('/planner')
    })
  }

  if (!open) {
    return (
      <div className="border-t border-gray-100 pt-4">
        <button type="button" onClick={() => setOpen(true)} className="text-xs text-gray-400 hover:text-red-700">
          {t('deleteProject')}
        </button>
      </div>
    )
  }

  return (
    <section className="rounded-2xl border border-red-200 bg-red-50/40 p-4" aria-labelledby="danger-h">
      <h2 id="danger-h" className="text-base font-medium text-red-800">{t('deleteThisProject')}</h2>
      <p className="mt-1 text-sm text-gray-600">{t('removesTheProjectForGood')}</p>
      <div className="mt-3 space-y-2">
        <label className="block text-sm text-gray-700">
          {t.rich('typeToConfirm', { title, b: (c) => <strong>{c}</strong> })}
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoFocus
            className="mt-1 block w-full max-w-sm rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900"
          />
        </label>
        <div className="flex items-center gap-3">
          <button type="button" onClick={submit} disabled={!matches || isPending} className="rounded-full bg-red-600 px-4 py-1.5 text-xs font-medium text-white disabled:opacity-40">
            {isPending ? tc('deleting') : t('deletePermanently')}
          </button>
          <button type="button" onClick={() => { setOpen(false); setTyped(''); setError(null) }} className="text-xs text-gray-500 hover:text-gray-800">{tc('cancel')}</button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>
    </section>
  )
}
