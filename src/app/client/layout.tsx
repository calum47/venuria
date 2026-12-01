import { getTranslations } from 'next-intl/server'
import { Rings } from '@/components/brand/Rings'
import { SignOutButton } from '@/components/auth/SignOutButton'
import { projectTitle } from '@/lib/projectTitle'
import { requireCouple, loadCoupleProject } from './data'
import CoupleTabs from './CoupleTabs'

/** The couple's own area (migration 078): one project, only the parts the planner decided they see. */
export default async function CoupleLayout({ children }: { children: React.ReactNode }) {
  const { ctx, admin } = await requireCouple()
  const project = await loadCoupleProject(admin, ctx.projectId)
  const t = await getTranslations('CoupleArea')
  const title = project ? projectTitle(project.coupleNames, project.venueName) : ''

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-brand-100 bg-white">
        <div className="mx-auto flex max-w-5xl 3xl:max-w-[88rem] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
          <span className="flex items-center gap-2 text-gray-900">
            <Rings className="h-5 w-7 text-brand-500" />
            <span className="font-serif text-2xl font-semibold leading-none tracking-tight">{title || 'Venuria'}</span>
          </span>
          <span className="ml-auto flex items-center gap-3">
            <span className="hidden text-xs text-gray-500 sm:inline">{t('signedInAs', { name: ctx.username })}</span>
            <SignOutButton />
          </span>
          <CoupleTabs />
        </div>
      </header>
      <main className="mx-auto max-w-5xl 3xl:max-w-[88rem] px-4 py-8 sm:px-6">{children}</main>
    </div>
  )
}
