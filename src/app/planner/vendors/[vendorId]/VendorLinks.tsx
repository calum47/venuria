'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { EyeToggle } from '@/components/ui/icons'
import LinkPassword from '@/components/links/LinkPassword'
import { MAX_LINK_LABEL, displayUrl, type LinkItem } from '@/lib/projectLinks'
import { deleteLink, revealLinkPassword, saveLink, setLinkShared } from './linkActions'

type Draft = { id?: string; label: string; url: string; shared: boolean; needsPassword: boolean; password: string; hadPassword: boolean }
const EMPTY: Draft = { label: '', url: '', shared: false, needsPassword: false, password: '', hadPassword: false }

/** A vendor's links (e.g. a private price or gallery page), each with an optional password, private or shown to the couples of its weddings. */
export default function VendorLinks({ vendorId, initial }: { vendorId: string; initial: LinkItem[] }) {
  const t = useTranslations('Links')
  const [links, setLinks] = useState(initial)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!draft) return
    setBusy('form')
    setError(null)
    const r = await saveLink(vendorId, draft)
    setBusy(null)
    if (!r.ok) return setError(r.error)
    setLinks((ls) => (draft.id ? ls.map((l) => (l.id === r.link.id ? r.link : l)) : [...ls, r.link]))
    setDraft(null)
  }

  async function toggleShared(l: LinkItem) {
    setBusy(l.id)
    setError(null)
    const r = await setLinkShared(vendorId, l.id, !l.shared)
    setBusy(null)
    if (!r.ok) return setError(r.error)
    setLinks((ls) => ls.map((x) => (x.id === l.id ? { ...x, shared: !l.shared } : x)))
  }

  async function remove(l: LinkItem) {
    if (!window.confirm(t('confirmDelete', { label: l.label }))) return
    setBusy(l.id)
    setError(null)
    const r = await deleteLink(vendorId, l.id)
    setBusy(null)
    if (!r.ok) return setError(r.error)
    setLinks((ls) => ls.filter((x) => x.id !== l.id))
    if (draft?.id === l.id) setDraft(null)
  }

  return (
    <div className="space-y-3">
      {links.length === 0 && !draft && <p className="text-sm text-gray-400">{t('none')}</p>}

      {links.length > 0 && (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-gray-200 bg-white">
          {links.map((l) => (
            <li key={l.id} className="flex items-start gap-3 px-4 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="block truncate font-medium text-gray-900 hover:text-brand-700">
                  {l.label} <span aria-hidden className="text-gray-300">↗</span>
                </a>
                <span className="block truncate text-xs text-gray-400">{displayUrl(l.url)}</span>
                {l.hasPassword && <LinkPassword reveal={() => revealLinkPassword(vendorId, l.id)} />}
              </div>
              <EyeToggle on={l.shared} disabled={busy === l.id} onClick={() => toggleShared(l)} labelOn={t('hideFromCouple')} labelOff={t('showToCouple')} />
              <button
                type="button"
                onClick={() => setDraft({ id: l.id, label: l.label, url: l.url, shared: l.shared, needsPassword: l.hasPassword, password: '', hadPassword: l.hasPassword })}
                className="shrink-0 rounded px-1.5 text-xs text-gray-400 hover:text-gray-700"
              >
                {t('edit')}
              </button>
              <button type="button" onClick={() => remove(l)} disabled={busy === l.id} className="shrink-0 rounded px-1.5 text-base leading-none text-gray-300 hover:text-red-600" aria-label={t('deleteLabel', { label: l.label })} title={t('delete')}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {draft ? (
        <form onSubmit={submit} className="space-y-2.5 rounded-xl border border-gray-200 bg-white p-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <input
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
              maxLength={MAX_LINK_LABEL}
              placeholder={t('labelPlaceholder')}
              aria-label={t('label')}
              required
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            />
            <input
              value={draft.url}
              onChange={(e) => setDraft({ ...draft, url: e.target.value })}
              placeholder={t('urlPlaceholder')}
              aria-label={t('url')}
              inputMode="url"
              required
              className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-gray-700">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={draft.needsPassword} onChange={(e) => setDraft({ ...draft, needsPassword: e.target.checked, password: '' })} />
              {t('needsPassword')}
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={draft.shared} onChange={(e) => setDraft({ ...draft, shared: e.target.checked })} />
              {t('shareWithCouple')}
            </label>
          </div>
          {draft.needsPassword && (
            <input
              type="password"
              value={draft.password}
              onChange={(e) => setDraft({ ...draft, password: e.target.value })}
              placeholder={draft.hadPassword ? t('passwordKeep') : t('password')}
              aria-label={t('password')}
              autoComplete="new-password"
              required={!draft.hadPassword}
              className="w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm sm:w-1/2"
            />
          )}
          <div className="flex items-center gap-2">
            <button type="submit" disabled={busy === 'form'} className="rounded-full bg-brand-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50">
              {t('save')}
            </button>
            <button type="button" onClick={() => { setDraft(null); setError(null) }} className="rounded-full px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100">
              {t('cancel')}
            </button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setDraft(EMPTY)} className="text-sm font-medium text-brand-700 hover:text-brand-800">
          + {t('add')}
        </button>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}
