'use client'

import { useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {
  deleteAccount,
  deleteCompany,
  deleteVenue,
  previewCompanyDelete,
  previewAccountDelete,
  previewVenueDelete,
  type AccountPreview,
  type CompanyPreview,
  type ProjectRef,
  type VenuePreview,
} from './deleteActions'

const linkBtn = 'text-xs text-gray-400 hover:text-red-700'

/** A small "Delete" link that opens a confirmation dialog with what will be removed, loaded fresh from the server. */
function DeleteShell<P>({
  label,
  load,
  render,
}: {
  label: string
  load: () => Promise<{ preview?: P; error?: string }>
  render: (p: P, close: () => void) => ReactNode
}) {
  const t = useTranslations('Admin')
  const [open, setOpen] = useState(false)
  const [preview, setPreview] = useState<P | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, startLoading] = useTransition()

  const openDialog = () => {
    setOpen(true)
    setPreview(null)
    setError(null)
    startLoading(async () => {
      const r = await load()
      if (r.error) setError(r.error)
      else setPreview(r.preview ?? null)
    })
  }
  const close = () => setOpen(false)

  return (
    <>
      <button type="button" onClick={openDialog} className={linkBtn} aria-label={`${t('delete')} ${label}`}>
        {t('delete')}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label={label} onMouseDown={close}>
          <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
            {loading && <p className="text-sm text-gray-500">{t('loadingPreview')}</p>}
            {error && <p className="text-sm text-red-600">{error}</p>}
            {preview && render(preview, close)}
            {!preview && !loading && (
              <button type="button" onClick={close} className="mt-4 text-xs text-gray-500 hover:text-gray-800">
                {t('close')}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  )
}

/** Type-to-confirm footer shared by both dialogs. */
function ConfirmFooter({
  word,
  blocked,
  extra,
  onConfirm,
  close,
}: {
  word: string
  blocked: boolean
  extra?: ReactNode
  onConfirm: (typed: string) => Promise<{ error?: string; warning?: string }>
  close: () => void
}) {
  const t = useTranslations('Admin')
  const tc = useTranslations('Common')
  const router = useRouter()
  const [typed, setTyped] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [pending, start] = useTransition()
  const matches = typed.trim().toLowerCase() === word.trim().toLowerCase()

  if (warning) {
    return (
      <div className="mt-4 space-y-3">
        <p className="text-sm text-amber-700">{warning}</p>
        <button type="button" onClick={() => { close(); router.refresh() }} className="rounded-full border border-gray-200 px-4 py-1.5 text-xs text-gray-700">
          {t('close')}
        </button>
      </div>
    )
  }

  return (
    <div className="mt-4 space-y-3">
      {!blocked && (
        <>
          {extra}
          <label className="block text-sm text-gray-700">
            {t.rich('typeToConfirm', { word, b: (c) => <strong className="break-all">{c}</strong> })}
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900" />
          </label>
        </>
      )}
      <div className="flex items-center gap-3">
        {!blocked && (
          <button
            type="button"
            disabled={!matches || pending}
            onClick={() =>
              start(async () => {
                setError(null)
                const r = await onConfirm(typed)
                if (r.error) setError(r.error)
                else if (r.warning) setWarning(r.warning)
                else {
                  close()
                  router.refresh()
                }
              })
            }
            className="rounded-full bg-red-600 px-4 py-1.5 text-xs font-medium text-white disabled:opacity-40"
          >
            {pending ? tc('deleting') : t('deletePermanently')}
          </button>
        )}
        <button type="button" onClick={close} className="text-xs text-gray-500 hover:text-gray-800">
          {blocked ? t('close') : tc('cancel')}
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

function ProjectList({ projects }: { projects: ProjectRef[] }) {
  return (
    <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
      {projects.map((p) => (
        <li key={p.id}>
          <span className="text-gray-900">{p.title}</span>
          {(p.owner || p.team) && <span className="text-gray-400"> · {[p.owner, p.team].filter(Boolean).join(' · ')}</span>}
        </li>
      ))}
    </ul>
  )
}

export function DeleteAccountButton({ userId, label }: { userId: string; label: string }) {
  const t = useTranslations('Admin')
  return (
    <DeleteShell<AccountPreview>
      label={label}
      load={() => previewAccountDelete(userId)}
      render={(p, close) => <AccountBody p={p} close={close} t={t} />}
    />
  )
}

function AccountBody({ p, close, t }: { p: AccountPreview; close: () => void; t: ReturnType<typeof useTranslations<'Admin'>> }) {
  const [withProjects, setWithProjects] = useState(false)
  const pl = p.planner
  const alone = pl ? pl.othersInTeam === 0 : false
  const needsTick = !!pl && alone && pl.projects.length > 0
  const blocked = !!p.blocked

  return (
    <>
      <h2 className="font-serif text-2xl font-semibold text-gray-900">{t('deleteAccountTitle', { name: p.name })}</h2>
      {p.blocked === 'admin' && <p className="mt-2 text-sm text-red-700">{t('blockedAdmin')}</p>}
      {p.blocked === 'managerWithTeam' && pl && (
        <p className="mt-2 text-sm text-red-700">{t('blockedManager', { name: p.name, team: pl.teamName, count: pl.othersInTeam })}</p>
      )}
      {!blocked && (
        <>
          <p className="mt-3 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('thisDeletes')}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-700">
            <li>{t('delLogin', { email: p.email })}</li>
            {pl && <li>{t('delPlanner', { team: pl.teamName })}</li>}
            {p.roles.includes('venue') && <li>{t('delVenueManager', { venue: p.venueName ?? '—' })}</li>}
            {p.roles.includes('vendor') && <li>{t('delVendor', { company: p.companyName ?? '—' })}</li>}
            {p.roles.includes('couple') && <li>{t('delCouple')}</li>}
            {pl?.teamDeleted && <li>{t('delTeam', { team: pl.teamName })}</li>}
          </ul>
          {pl && !alone && pl.projects.length > 0 && (
            <div className="mt-3 text-sm text-gray-700">
              {t('projectsMoveTo', { count: pl.projects.length, manager: pl.managerName ?? '—' })}
              <ProjectList projects={pl.projects} />
            </div>
          )}
          {needsTick && (
            <div className="mt-3 text-sm text-gray-700">
              {t('plannerProjects', { count: pl.projects.length })}
              <ProjectList projects={pl.projects} />
            </div>
          )}
        </>
      )}
      <ConfirmFooter
        word={p.email}
        blocked={blocked}
        close={close}
        extra={
          needsTick ? (
            <>
              <label className="flex items-center gap-2 text-sm text-gray-800">
                <input type="checkbox" checked={withProjects} onChange={(e) => setWithProjects(e.target.checked)} />
                {t('alsoDeleteProjects', { count: pl.projects.length })}
              </label>
              {!withProjects && <p className="text-xs text-red-700">{t('tickToDeleteProjects')}</p>}
            </>
          ) : null
        }
        onConfirm={(typed) => {
          if (needsTick && !withProjects) return Promise.resolve({ error: t('tickToDeleteProjects') })
          const fd = new FormData()
          fd.set('userId', p.userId)
          fd.set('confirm', typed)
          if (withProjects) fd.set('deleteProjects', 'yes')
          return deleteAccount(fd)
        }}
      />
    </>
  )
}

export function DeleteVenueButton({ venueId, label }: { venueId: string; label: string }) {
  const t = useTranslations('Admin')
  return (
    <DeleteShell<VenuePreview>
      label={label}
      load={() => previewVenueDelete(venueId)}
      render={(p, close) => <VenueBody p={p} close={close} t={t} />}
    />
  )
}

function VenueBody({ p, close, t }: { p: VenuePreview; close: () => void; t: ReturnType<typeof useTranslations<'Admin'>> }) {
  const [withLogins, setWithLogins] = useState(false)
  const blocked = p.projects.length > 0 || p.catalogInUse > 0
  const deletable = p.managers.filter((m) => !m.otherRoles)
  const kept = p.managers.filter((m) => m.otherRoles)

  return (
    <>
      <h2 className="font-serif text-2xl font-semibold text-gray-900">{t('deleteVenueTitle', { name: p.name })}</h2>
      {blocked ? (
        <div className="mt-2 text-sm text-red-700">
          {p.projects.length > 0 ? (
            <>
              {t('blockedVenue', { count: p.projects.length })}
              <ProjectList projects={p.projects} />
            </>
          ) : (
            t('blockedCatalog', { count: p.catalogInUse })
          )}
        </div>
      ) : (
        <>
          <p className="mt-3 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('thisDeletes')}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-700">
            <li>{t('delAreas', { count: p.areas })}</li>
            {p.stockItems > 0 && <li>{t('delVenueStock', { count: p.stockItems })}</li>}
            {p.managers.map((m) => (
              <li key={m.userId}>{t('delManagerLink', { name: m.name, email: m.email })}</li>
            ))}
          </ul>
          {kept.map((m) => (
            <p key={m.userId} className="mt-2 text-xs text-gray-500">{t('loginKeptOtherRoles', { name: m.name })}</p>
          ))}
        </>
      )}
      <ConfirmFooter
        word={p.name}
        blocked={blocked}
        close={close}
        extra={
          deletable.length > 0 ? (
            <label className="flex items-center gap-2 text-sm text-gray-800">
              <input type="checkbox" checked={withLogins} onChange={(e) => setWithLogins(e.target.checked)} />
              {t('alsoDeleteManagerLogins', { count: deletable.length, names: deletable.map((m) => m.name).join(', ') })}
            </label>
          ) : null
        }
        onConfirm={(typed) => {
          const fd = new FormData()
          fd.set('venueId', p.venueId)
          fd.set('confirm', typed)
          if (withLogins) fd.set('deleteLogins', 'yes')
          return deleteVenue(fd)
        }}
      />
    </>
  )
}

export function DeleteCompanyButton({ companyId, label }: { companyId: string; label: string }) {
  const t = useTranslations('Admin')
  return (
    <DeleteShell<CompanyPreview>
      label={label}
      load={() => previewCompanyDelete(companyId)}
      render={(p, close) => <CompanyBody p={p} close={close} t={t} />}
    />
  )
}

function CompanyBody({ p, close, t }: { p: CompanyPreview; close: () => void; t: ReturnType<typeof useTranslations<'Admin'>> }) {
  const [withLogins, setWithLogins] = useState(false)
  const blocked = p.projects.length > 0 || p.catalogInUse > 0
  const deletable = p.logins.filter((m) => !m.otherRoles)
  const kept = p.logins.filter((m) => m.otherRoles)

  return (
    <>
      <h2 className="font-serif text-2xl font-semibold text-gray-900">{t('deleteCompanyTitle', { name: p.name })}</h2>
      {blocked ? (
        <div className="mt-2 text-sm text-red-700">
          {p.projects.length > 0 ? (
            <>
              {t('blockedCompany', { count: p.projects.length })}
              <ProjectList projects={p.projects} />
            </>
          ) : (
            t('blockedCatalog', { count: p.catalogInUse })
          )}
        </div>
      ) : (
        <>
          <p className="mt-3 text-[11px] font-medium uppercase tracking-wide text-gray-400">{t('thisDeletes')}</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-gray-700">
            {p.catalogItems > 0 && <li>{t('delCompanyCatalog', { count: p.catalogItems })}</li>}
            {p.teamDeleted && <li>{t('delCompanyTeam')}</li>}
            {p.logins.map((m) => (
              <li key={m.userId}>{t('delCompanyLogin', { name: m.name, email: m.email })}</li>
            ))}
          </ul>
          {p.directoryEntries > 0 && <p className="mt-2 text-xs text-gray-500">{t('directoryKept', { count: p.directoryEntries })}</p>}
          {kept.map((m) => (
            <p key={m.userId} className="mt-2 text-xs text-gray-500">{t('loginKeptOtherRoles', { name: m.name })}</p>
          ))}
        </>
      )}
      <ConfirmFooter
        word={p.name}
        blocked={blocked}
        close={close}
        extra={
          deletable.length > 0 ? (
            <label className="flex items-center gap-2 text-sm text-gray-800">
              <input type="checkbox" checked={withLogins} onChange={(e) => setWithLogins(e.target.checked)} />
              {t('alsoDeleteVendorLogins', { count: deletable.length, names: deletable.map((m) => m.name).join(', ') })}
            </label>
          ) : null
        }
        onConfirm={(typed) => {
          const fd = new FormData()
          fd.set('companyId', p.companyId)
          fd.set('confirm', typed)
          if (withLogins) fd.set('deleteLogins', 'yes')
          return deleteCompany(fd)
        }}
      />
    </>
  )
}
