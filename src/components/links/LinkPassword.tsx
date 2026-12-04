'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'

type Reveal = () => Promise<{ ok: true; password: string } | { ok: false; error: string }>

/**
 * A saved website password: dots until "Show", plus "Copy". The password is fetched from the server only when
 * one of the two is pressed, and is forgotten again on "Hide".
 */
export default function LinkPassword({ reveal }: { reveal: Reveal }) {
  const t = useTranslations('Links')
  const [plain, setPlain] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  async function fetchIt(): Promise<string | null> {
    if (plain !== null) return plain
    setBusy(true)
    const r = await reveal()
    setBusy(false)
    if (!r.ok) {
      setNote(r.error)
      return null
    }
    return r.password
  }

  async function toggle() {
    if (plain !== null) return setPlain(null)
    const p = await fetchIt()
    if (p !== null) setPlain(p)
  }

  async function copy() {
    const p = await fetchIt()
    if (p === null) return
    try {
      await navigator.clipboard.writeText(p)
      setNote(t('copied'))
    } catch {
      setNote(t('errCopy'))
    }
    setTimeout(() => setNote(null), 2000)
  }

  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-xs text-gray-500">
      <span aria-hidden>🔒</span>
      <span className={`min-w-0 truncate font-mono ${plain !== null ? 'select-all text-gray-800' : 'tracking-widest'}`}>{plain ?? '••••••••'}</span>
      <button type="button" onClick={toggle} disabled={busy} className="shrink-0 text-brand-700 hover:text-brand-800 disabled:opacity-50">
        {plain !== null ? t('hide') : t('show')}
      </button>
      <button type="button" onClick={copy} disabled={busy} className="shrink-0 text-brand-700 hover:text-brand-800 disabled:opacity-50">
        {t('copy')}
      </button>
      {note && <span role="status" className="shrink-0 text-gray-400">{note}</span>}
    </span>
  )
}
