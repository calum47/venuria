'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import InfoTip from '@/components/ui/InfoTip'
import type { Locale } from '@/i18n/config'
import type { DbDocumentKind, DbProjectDocument, DbProjectPayment, DbTeamCategory, DbTeamVendor, DbThreadNote, DbUserPaymentLabel, DbVendorThread } from '@/types/db'
import {
  createPayment,
  createPayments,
  addPaymentLabel,
  deletePaymentLabel,
  splitPayment,
  deletePayment,
  deleteProjectDocument,
  getDocumentUrl,
  linkPaymentsToVendor,
  copyPdfObject,
  registerDocument,
  removeStagedPdf,
  setPaymentPaid,
  setVisibleToCouple,
  updatePayment,
  type PaymentInput,
  type PaymentPart,
} from '@/lib/supabase/paymentQueries'
import {
  formatBytes,
  formatMoney,
  parseAmount,
  initialCalendarMonth,
  monthGrid,
  monthLabel,
  paymentStatus,
  paymentTotals,
  partLabel,
  shiftMonth,
  sortPayments,
  sumAmounts,
  weekdayLabels,
} from '@/lib/payments'
import { formatDate, formatDateNoWeekday, isIsoDate, todayIso } from '@/lib/projectDates'
import { DateField } from '@/components/DateField'
import DocumentsSection from './DocumentsSection'
import { TeamVendorNamesContext } from './VendorCombo'
import { createVendor } from '@/lib/supabase/timetableQueries'
import PaymentForm, { type PendingPdf } from './PaymentForm'
import PdfImportReview from './PdfImportReview'
import { stageFromDocument, stagePdf, type StagedPdf } from './pdfStaging'
import { UploadForm, btn, btnPrimary, errMsg, input } from './documentUi'
import { requestBellRefresh } from '@/lib/notifications'
import SidePanel from '@/components/ui/SidePanel'
import { EyeIcon, EyeToggle, FileIcon } from '@/components/ui/icons'
import { PaymentLabelsContext, type PaymentLabelsValue } from './ForField'
import { SplitEditor, initialSplitRows, validateSplit, type SplitRow } from './SplitEditor'
import VendorResolveDialog, { vendorKey, type VendorRef } from './VendorResolveDialog'

const navBtn = 'flex h-7 w-7 items-center justify-center rounded-full text-sm text-gray-600 hover:bg-gray-100'

type View = 'list' | 'calendar'
type Tab = 'payments' | 'documents'

type Props = {
  projectId: string
  teamId: string
  currency: string
  eventDate: string | null
  initialView: View
  initialTab?: Tab
  /** Which page this is: Money → Payments or Vendors (documents). The tab strip shows only after an action switches away from it. */
  mode?: Tab
  /** The signed-in user's saved "For" options (migration 084). */
  initialPaymentLabels: DbUserPaymentLabel[]
  initialPayments: DbProjectPayment[]
  initialDocuments: DbProjectDocument[]
  /** The team's vendor list (team_vendors): suggestions while typing, the current name of linked vendors, and the list every payment's vendor must come from. */
  vendors: DbTeamVendor[]
  /** The team's category list (migration 075), for vendors added from this page. */
  categories: DbTeamCategory[]
  /** Venuria vendors tagged on this project, their request threads and notes (migration 061). */
  projectVendors: { id: string; name: string }[]
  threads: DbVendorThread[]
  notes: DbThreadNote[]
  /** Managers and Leads can save a document into the vendor library. */
  canLinkVendor?: boolean
}

const VENDOR_COLOURS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#06b6d4', '#8b5cf6', '#ef4444', '#84cc16']

export default function PaymentsApp({ projectId, teamId, currency, eventDate, initialView, mode = 'payments', initialTab = mode, initialPaymentLabels, initialPayments, initialDocuments, vendors, categories, projectVendors, threads, notes, canLinkVendor = false }: Props) {
  const t = useTranslations('Pay')
  const tip = useTranslations('Tips')
  const locale = useLocale() as Locale
  const [vendorList, setVendorList] = useState<DbTeamVendor[]>(vendors)
  const teamVendors = useMemo(() => {
    const names = vendorList.map((v) => v.name)
    const add = async (name: string) => {
        try {
          const v = await createVendor(teamId, { name, colour: VENDOR_COLOURS[vendorList.length % VENDOR_COLOURS.length], contact_name: null, phone: null, email: null, instagram: null, notes: null })
          setVendorList((cur) => [...cur, v].sort((x, y) => x.name.localeCompare(y.name)))
        } catch (e) {
          // Already on the list under the same name (any letter case): nothing to add.
          if (typeof e === 'object' && e && 'code' in e && (e as { code?: string }).code === '23505') return
          throw e
        }
    }
    const ensure = async (name: string) => {
      const key = name.trim().toLowerCase()
      if (key && !names.some((n) => n.trim().toLowerCase() === key)) await add(name.trim())
    }
    return { names, add, ensure }
  }, [vendorList, teamId])
  const vendorNameById = useMemo(() => new Map(vendorList.map((v) => [v.id, v.name])), [vendorList])
  // Names typed that are not on the team list wait here until the planner adds or matches them.
  const [resolving, setResolving] = useState<{ names: string[]; done: (m: Map<string, VendorRef> | null) => void } | null>(null)

  /**
   * Every payment needs a vendor from the team list. Returns typed-name key → vendor for all `names`,
   * asking the planner about the ones not on the list; null if they cancel.
   */
  const resolveVendors = (names: string[]): Promise<Map<string, VendorRef> | null> => {
    const known = new Map(vendorList.map((v) => [vendorKey(v.name), { id: v.id, name: v.name }]))
    const unknown = [...new Map(names.filter((n) => !known.has(vendorKey(n))).map((n) => [vendorKey(n), n])).values()]
    if (unknown.length === 0) return Promise.resolve(known)
    return new Promise((resolve) =>
      setResolving({
        names: unknown,
        done: (m) => {
          setResolving(null)
          resolve(m ? new Map([...known, ...m]) : null)
        },
      }),
    )
  }
  /** A linked vendor shows its current name (it may have been renamed since the payment was saved). */
  const vendorOf = (p: DbProjectPayment) => (p.vendor_id ? vendorNameById.get(p.vendor_id) : undefined) ?? p.vendor_name
  // numeric(12,2) can arrive as a string from some clients — normalise once.
  const [payments, setPayments] = useState<DbProjectPayment[]>(() =>
    initialPayments.map((p) => ({ ...p, amount: Number(p.amount) })),
  )
  // The nav bell lists payments due soon: tell it whenever the payments change here.
  useEffect(() => {
    requestBellRefresh()
  }, [payments])
  const [documents, setDocuments] = useState<DbProjectDocument[]>(initialDocuments)
  const [error, setError] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [payingId, setPayingId] = useState<string | null>(null)
  const [payDate, setPayDate] = useState(todayIso())
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [attachingFor, setAttachingFor] = useState<string | null>(null) // payment id, or 'general'
  const [busy, setBusy] = useState<string | null>(null)
  const [view, setView] = useState<View>(initialView)
  const [tab, setTab] = useState<Tab>(initialTab)
  const [splittingId, setSplittingId] = useState<string | null>(null)
  const [splitRows, setSplitRows] = useState<SplitRow[]>([])
  const [splitError, setSplitError] = useState<string | null>(null)
  const [transportForId, setTransportForId] = useState<string | null>(null) // payment whose vendor gets the charge
  const [transportAmount, setTransportAmount] = useState('')
  const [transportDue, setTransportDue] = useState('')
  const [transportError, setTransportError] = useState<string | null>(null)
  const [labelOptions, setLabelOptions] = useState<DbUserPaymentLabel[]>(initialPaymentLabels)
  const paymentLabels = useMemo<PaymentLabelsValue>(
    () => ({
      options: labelOptions,
      add: async (label) => {
        const row = await addPaymentLabel(label)
        setLabelOptions((cur) => [...cur, row].sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' })))
      },
      remove: async (id) => {
        await deletePaymentLabel(id)
        setLabelOptions((cur) => cur.filter((o) => o.id !== id))
      },
    }),
    [labelOptions],
  )
  // "Add payment from PDF": null | reading the PDF | reviewing what was read (nothing saved yet)
  const [importing, setImporting] = useState<{ stage: 'reading'; fileName: string } | { stage: 'review'; staged: StagedPdf } | null>(null)
  const importInput = useRef<HTMLInputElement>(null)

  const sorted = useMemo(() => sortPayments(payments), [payments])
  const totals = useMemo(() => paymentTotals(payments), [payments])
  const docsByPayment = useMemo(() => {
    const m = new Map<string, DbProjectDocument[]>()
    for (const d of documents) if (d.payment_id) m.set(d.payment_id, [...(m.get(d.payment_id) ?? []), d])
    return m
  }, [documents])
  const money = (n: number) => formatMoney(n, currency, locale)

  /** List view: one group per vendor, vendors A–Z; inside a group unpaid first by due date (sortPayments). */
  const vendorGroups = useMemo(() => {
    const groups = new Map<string, { key: string; name: string; payments: DbProjectPayment[] }>()
    for (const p of sorted) {
      const name = vendorOf(p).trim()
      const key = p.vendor_id ?? `name:${name.toLowerCase()}`
      const g = groups.get(key)
      if (g) g.payments.push(p)
      else groups.set(key, { key, name, payments: [p] })
    }
    return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorted, vendorNameById])
  // Vendors with an overdue payment start open, so what needs attention is visible straight away.
  const [openVendors, setOpenVendors] = useState<Set<string>>(() => new Set(vendorGroups.filter((g) => g.payments.some((p) => paymentStatus(p).kind === 'overdue')).map((g) => g.key)))
  const [filesOpen, setFilesOpen] = useState<Set<string>>(() => new Set())
  const allVendorsOpen = vendorGroups.length > 0 && vendorGroups.every((g) => openVendors.has(g.key))
  const toggleVendor = (key: string) =>
    setOpenVendors((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const run = async (key: string, fn: () => Promise<void>) => {
    setError(null)
    setBusy(key)
    try {
      await fn()
    } catch (e) {
      setError(errMsg(e, t('somethingWrong')))
    } finally {
      setBusy(null)
    }
  }

  // The choice lives in the URL (?view=calendar) so a refresh or a shared link keeps it.
  // replaceState integrates with the Next router (see the SPA guide) — no navigation, no reload.
  const changeView = (v: View) => {
    setView(v)
    const url = new URL(window.location.href)
    if (v === 'calendar') url.searchParams.set('view', 'calendar')
    else url.searchParams.delete('view')
    window.history.replaceState(null, '', url)
  }

  // Same for the tab (?tab=documents).
  const changeTab = (next: Tab) => {
    setTab(next)
    const url = new URL(window.location.href)
    if (next === 'documents') url.searchParams.set('tab', 'documents')
    else url.searchParams.delete('tab')
    window.history.replaceState(null, '', url)
  }

  const replacePayment = (p: DbProjectPayment) =>
    setPayments((cur) => cur.map((x) => (x.id === p.id ? { ...p, amount: Number(p.amount) } : x)))

  const savePayment = (id: string | null, typed: PaymentInput, pdf?: PendingPdf) =>
    run(id ?? 'new', async () => {
      const vendors = await resolveVendors([typed.vendorName])
      if (!vendors) return
      const v = { ...typed, vendorName: vendors.get(vendorKey(typed.vendorName))!.name }
      if (id) {
        replacePayment(await updatePayment(id, v))
        setEditingId(null)
        if (pdf) await attachPdf(pdf, id, v.vendorName)
      } else {
        const p = await createPayment(projectId, v)
        setPayments((cur) => [...cur, { ...p, amount: Number(p.amount) }])
        setShowAdd(false)
      }
    })

  /** A new payment split into instalments: one row per part, all saved or none (same insert as the PDF import). */
  const saveSplitNew = (typed: Omit<PaymentInput, 'amount' | 'dueDate'>, parts: PaymentPart[]) =>
    run('new', async () => {
      const vendors = await resolveVendors([typed.vendorName])
      if (!vendors) return
      const vendorName = vendors.get(vendorKey(typed.vendorName))!.name
      const created = await createPayments(
        projectId,
        parts.map((part, i) => ({ vendorName, label: partLabel(typed.label, i, parts.length), amount: part.amount, dueDate: part.dueDate, notes: part.notes ?? typed.notes })),
      )
      setPayments((cur) => [...cur, ...created.map((p) => ({ ...p, amount: Number(p.amount) }))])
      setShowAdd(false)
    })

  const startTransport = (p: DbProjectPayment) => {
    setTransportForId(p.id)
    setTransportAmount('')
    setTransportDue('')
    setTransportError(null)
    setShowAdd(false)
    setEditingId(null)
    setSplittingId(null)
  }

  /** A new payment under the same vendor; "For" starts as "Transport" and stays editable afterwards. */
  const saveTransport = (from: DbProjectPayment) => {
    const amount = parseAmount(transportAmount)
    if (amount === null) return setTransportError(t('enterAmount'))
    if (!isIsoDate(transportDue)) return setTransportError(t('enterDueDate'))
    setTransportError(null)
    return run(from.id, async () => {
      const created = await createPayment(projectId, { vendorName: vendorOf(from), label: t('transportLabel'), amount, dueDate: transportDue, notes: null })
      setPayments((cur) => [...cur, { ...created, amount: Number(created.amount) }])
      setTransportForId(null)
    })
  }

  const startSplit = (p: DbProjectPayment) => {
    setSplittingId(p.id)
    setSplitRows(initialSplitRows(p.amount, p.due_date, p.notes))
    setSplitError(null)
    setShowAdd(false)
    setEditingId(null)
    setTransportForId(null)
  }

  const saveSplit = (p: DbProjectPayment) => {
    const v = validateSplit(splitRows, p.amount, t)
    if ('error' in v) return setSplitError(v.error)
    setSplitError(null)
    return run(p.id, async () => {
      const [first, ...rest] = await splitPayment(p, v.parts)
      setPayments((cur) => [...cur.map((x) => (x.id === first.id ? { ...first, amount: Number(first.amount) } : x)), ...rest.map((r) => ({ ...r, amount: Number(r.amount) }))])
      setSplittingId(null)
    })
  }

  /**
   * Records the database row for a PDF that was staged in the bucket. If that fails the payment is
   * already saved, so say exactly that instead of pretending everything failed.
   */
  const attachPdf = async (pdf: PendingPdf, paymentId: string | null, vendorName: string | null) => {
    try {
      const doc = await registerDocument({
        projectId,
        paymentId,
        vendorName,
        kind: pdf.kind,
        label: pdf.label,
        storagePath: pdf.path,
        sizeBytes: pdf.size,
      })
      setDocuments((cur) => [doc, ...cur])
    } catch (e) {
      await removeStagedPdf(pdf.path)
      setError(t('payNotAttached', { error: errMsg(e, t('somethingWrong')) }))
    }
  }

  // ── Add payment from PDF ──
  const startImport = async (file: File | null) => {
    if (!file) return
    setError(null)
    setShowAdd(false)
    setEditingId(null)
    setImporting({ stage: 'reading', fileName: file.name })
    try {
      setImporting({ stage: 'review', staged: await stagePdf(file, teamId, projectId, t) })
    } catch (e) {
      setError(errMsg(e, t('somethingWrong')))
      setImporting(null)
    }
  }

  /** "Add payments from this document" on a document a vendor sent: same review window, vendor already filled in. */
  const importFromDocument = async (doc: DbProjectDocument) => {
    setError(null)
    setShowAdd(false)
    setEditingId(null)
    setImporting({ stage: 'reading', fileName: doc.label })
    changeTab('payments')
    try {
      setImporting({ stage: 'review', staged: await stageFromDocument(doc, t) })
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setError(errMsg(e, t('somethingWrong')))
      setImporting(null)
    }
  }

  const cancelImport = () => {
    if (importing?.stage === 'review') void removeStagedPdf(importing.staged.path)
    setImporting(null)
  }

  const saveImport = (typed: PaymentInput[], pdf: { kind: DbDocumentKind; label: string }) => {
    if (importing?.stage !== 'review') return
    const staged = importing.staged
    return run('import', async () => {
      const vendors = await resolveVendors(typed.map((x) => x.vendorName))
      if (!vendors) return
      const inputs = typed.map((x) => ({ ...x, vendorName: vendors.get(vendorKey(x.vendorName))!.name }))
      // One insert for all rows: they are all saved or none are.
      const created = await createPayments(projectId, inputs)
      setPayments((cur) => [...cur, ...created.map((p) => ({ ...p, amount: Number(p.amount) }))])
      setImporting(null)
      // The PDF is attached to every payment it created. The first uses the uploaded file itself; each
      // further payment gets its own copy (one file per document row), so removing the PDF from one
      // payment never touches the others. A failure on one payment does not stop the rest.
      const attached: DbProjectDocument[] = []
      const failed: string[] = []
      let usedOriginal = false
      for (const [i, p] of created.entries()) {
        let path = staged.path
        try {
          if (i > 0) path = await copyPdfObject(staged.path)
          const doc = await registerDocument({
            projectId,
            paymentId: p.id,
            vendorName: p.vendor_name,
            kind: pdf.kind,
            label: pdf.label,
            storagePath: path,
            sizeBytes: staged.size,
          })
          attached.push(doc)
          if (i === 0) usedOriginal = true
        } catch (e) {
          console.error('[payments/import] could not attach the PDF to', p.id, e)
          if (i > 0) await removeStagedPdf(path) // the copy exists but has no row
          failed.push(`${p.vendor_name} — ${p.label}`)
        }
      }
      // The uploaded file is only needed as the source for the copies; if it was not used, drop it.
      if (!usedOriginal) await removeStagedPdf(staged.path)
      if (attached.length > 0) setDocuments((cur) => [...attached.slice().reverse(), ...cur])
      if (failed.length > 0) {
        setError(t('paymentsNotAttached', { list: failed.join('; '), count: failed.length }))
      }
    })
  }

  /** An older payment whose vendor is not on the list: add or match it, then link every payment of this project with that name. */
  const linkUnlisted = (name: string) =>
    run(`link:${vendorKey(name)}`, async () => {
      const vendors = await resolveVendors([name])
      if (!vendors) return
      const vendor = vendors.get(vendorKey(name))!
      const rawNames = [...new Set(payments.filter((x) => !x.vendor_id && vendorKey(x.vendor_name) === vendorKey(name)).map((x) => x.vendor_name))]
      const linked = await linkPaymentsToVendor(projectId, rawNames, vendor.id)
      for (const p of linked) replacePayment(p)
    })

  const markPaid = (id: string) =>
    run(id, async () => {
      if (!isIsoDate(payDate)) throw new Error(t('validPaymentDate'))
      replacePayment(await setPaymentPaid(id, payDate))
      setPayingId(null)
    })

  const markUnpaid = (id: string) => run(id, async () => replacePayment(await setPaymentPaid(id, null)))

  const removePayment = (id: string) =>
    run(id, async () => {
      await deletePayment(id)
      setPayments((cur) => cur.filter((p) => p.id !== id))
      // The database keeps the documents and nulls their payment link — mirror that.
      setDocuments((cur) => cur.map((d) => (d.payment_id === id ? { ...d, payment_id: null } : d)))
      setConfirmDeleteId(null)
    })

  const removeDocument = (doc: DbProjectDocument) =>
    run(doc.id, async () => {
      await deleteProjectDocument(doc)
      setDocuments((cur) => cur.filter((d) => d.id !== doc.id))
    })

  const openDocument = (doc: DbProjectDocument) =>
    run(doc.id, async () => {
      // Open the tab synchronously (inside the click) so popup blockers allow it,
      // then point it at the short-lived signed URL.
      const w = window.open('', '_blank')
      try {
        const url = await getDocumentUrl(doc.storage_path, t)
        if (w) {
          w.opener = null
          w.location.href = url
        } else {
          window.location.href = url
        }
      } catch (e) {
        w?.close()
        throw e
      }
    })

  const onUploaded = (doc: DbProjectDocument) => {
    setDocuments((cur) => [doc, ...cur])
    setAttachingFor(null)
  }

  const toggleDocCouple = (doc: DbProjectDocument) =>
    run(doc.id, async () => {
      const on = !doc.visible_to_couple
      await setVisibleToCouple('project_documents', doc.id, on)
      setDocuments((cur) => cur.map((d) => (d.id === doc.id ? { ...d, visible_to_couple: on } : d)))
    })

  /** A file under a payment: open it, see whether the couple sees it (eye, click to change), remove it. */
  const renderDoc = (doc: DbProjectDocument) => (
    <li key={doc.id} className="flex items-center gap-2 py-1 text-xs text-gray-600">
      <FileIcon />
      <button onClick={() => openDocument(doc)} disabled={busy === doc.id} className="min-w-0 truncate text-left text-gray-800 hover:text-brand-700 hover:underline">
        {doc.label}
      </button>
      <span className="hidden shrink-0 text-gray-400 sm:inline">
        {t(`docKind_${doc.kind}`)} · {formatBytes(doc.size_bytes)} · {formatDateNoWeekday(doc.created_at.slice(0, 10), locale)}
      </span>
      {doc.uploaded_by_couple && <span className="shrink-0 rounded-full bg-brand-50 px-1.5 py-px text-[11px] text-brand-800">{t('fromCouple')}</span>}
      <span className="flex-1" />
      <EyeToggle on={!!doc.visible_to_couple} disabled={busy === doc.id} onClick={() => toggleDocCouple(doc)} labelOn={t('hideFromCouple')} labelOff={t('showToCouple')} />
      <button onClick={() => removeDocument(doc)} disabled={busy === doc.id} className="shrink-0 rounded px-1.5 text-base leading-none text-gray-300 hover:text-red-600" aria-label={t('removeLabel', { label: doc.label })} title={t('remove')}>
        ×
      </button>
    </li>
  )

  /** `showVendor` is false inside a vendor group of the list, where the group header already names the vendor. */
  const renderPayment = (p: DbProjectPayment, showVendor = true) => {
    const st = paymentStatus(p)
    const receipts = docsByPayment.get(p.id) ?? []
    const filesShown = filesOpen.has(p.id)
    const toggleCouple = () =>
      run(p.id, async () => {
        const on = !p.visible_to_couple
        await setVisibleToCouple('project_payments', p.id, on)
        replacePayment({ ...p, visible_to_couple: on })
      })
    const due = new Date(`${p.due_date}T00:00:00Z`)
    return (
      <li key={p.id} className="px-4 py-3">
        <div className="flex items-start gap-3">
          {/* Due date block, coloured by status. */}
          <span className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl leading-none ${st.kind === 'paid' ? 'bg-gray-50 text-gray-400' : st.kind === 'overdue' ? 'bg-red-50 text-red-700' : st.days <= 7 ? 'bg-amber-50 text-amber-800' : 'bg-brand-50 text-brand-800'}`} aria-hidden>
            <span className="text-base font-semibold tabular-nums">{due.getUTCDate()}</span>
            <span className="mt-0.5 text-[9px] uppercase tracking-wide">{due.toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' }).replace('.', '')}</span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="min-w-0 flex-1 text-sm text-gray-900">
                {showVendor ? <><span className="font-medium">{vendorOf(p)}</span> — {p.label}</> : <span className="font-medium">{p.label}</span>}
                {!p.vendor_id && (
                  <button type="button" onClick={() => linkUnlisted(p.vendor_name)} disabled={busy === `link:${vendorKey(p.vendor_name)}`} className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800 hover:bg-amber-100">
                    {t('notInVendorListFix')}
                  </button>
                )}
              </p>
              <p className={`text-sm font-medium tabular-nums ${p.paid_at ? 'text-gray-500' : 'text-gray-900'}`}>{money(p.amount)}</p>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <StatusPill status={st} />
              <span>{t('dueOn', { date: formatDateNoWeekday(p.due_date, locale) })}</span>
              {p.couple_proof_at && !p.paid_at && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">{t('coupleProofWaiting')}</span>}
              {p.visible_to_couple && <span className="inline-flex items-center gap-1 text-[11px] text-brand-700" title={t('visibleToCoupleHint')}><EyeIcon open className="h-3.5 w-3.5" />{t('visibleToCouple')}</span>}
              {receipts.length > 0 && (
                <button type="button" onClick={() => setFilesOpen((prev) => { const n = new Set(prev); if (n.has(p.id)) n.delete(p.id); else n.add(p.id); return n })} aria-expanded={filesShown} className="inline-flex items-center gap-1 rounded-full px-1.5 text-[11px] text-gray-500 hover:text-gray-900">
                  <FileIcon /> {t('filesN', { count: receipts.length })} <span aria-hidden className={`transition-transform ${filesShown ? 'rotate-180' : ''}`}>⌄</span>
                </button>
              )}
            </div>
            {p.notes && <p className="mt-1 text-xs text-gray-500">{p.notes}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {!p.paid_at && payingId !== p.id && (
              <button onClick={() => { setPayingId(p.id); setPayDate(todayIso()) }} className={btn}>{t('markPaid')}</button>
            )}
            <RowMenu label={t('more')}>
              <MenuItem onClick={() => { setEditingId(p.id); setShowAdd(false) }}>{t('edit')}</MenuItem>
              {!p.paid_at && <MenuItem onClick={() => startSplit(p)}>{t('splitPayment')}</MenuItem>}
              <MenuItem onClick={() => startTransport(p)}>{t('addTransportCharge')}</MenuItem>
              <MenuItem onClick={() => setAttachingFor(p.id)}>{t('attachReceipt')}</MenuItem>
              <MenuItem onClick={() => void toggleCouple()}>{p.visible_to_couple ? t('hideFromCouple') : t('showToCouple')}</MenuItem>
              {p.paid_at && <MenuItem onClick={() => void markUnpaid(p.id)}>{t('markUnpaid')}</MenuItem>}
              <MenuItem danger onClick={() => setConfirmDeleteId(p.id)}>{t('delete')}</MenuItem>
            </RowMenu>
          </div>
        </div>

        {payingId === p.id && (
          <div className="ml-14 mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-gray-50 px-3 py-2">
            <label htmlFor={`paid-on-${p.id}`} className="text-xs text-gray-600">{t('paidOn')}</label>
            <span className="w-36"><DateField id={`paid-on-${p.id}`} value={payDate} onChange={setPayDate} className={input} /></span>
            <button onClick={() => markPaid(p.id)} disabled={busy === p.id} className={btnPrimary + ' !py-1 !text-xs'}>{t('confirm')}</button>
            <button onClick={() => setPayingId(null)} className={btn}>{t('cancel')}</button>
          </div>
        )}
        {confirmDeleteId === p.id && (
          <div className="ml-14 mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            <span className="flex-1">{t('deleteThisPayment')}</span>
            <button onClick={() => removePayment(p.id)} disabled={busy === p.id} className="rounded-lg bg-red-600 px-2 py-1 text-white hover:bg-red-700">{t('delete')}</button>
            <button onClick={() => setConfirmDeleteId(null)} className={btn}>{t('keep')}</button>
          </div>
        )}
        {filesShown && receipts.length > 0 && (
          <ul className="ml-14 mt-2 divide-y divide-gray-100 border-l-2 border-gray-100 pl-3">
            {receipts.map(renderDoc)}
          </ul>
        )}
      </li>
    )
  }

  const editing = editingId ? payments.find((x) => x.id === editingId) ?? null : null
  const splitting = splittingId ? payments.find((x) => x.id === splittingId) ?? null : null
  const transporting = transportForId ? payments.find((x) => x.id === transportForId) ?? null : null
  const attaching = attachingFor ? payments.find((x) => x.id === attachingFor) ?? null : null

  return (
    <PaymentLabelsContext.Provider value={paymentLabels}>
    <TeamVendorNamesContext.Provider value={teamVendors}>
    <div className="space-y-6">
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      {resolving && (
        <VendorResolveDialog
          teamId={teamId}
          names={resolving.names}
          vendors={vendorList}
          categories={categories}
          onCreated={(v) => setVendorList((cur) => [...cur, v].sort((a, b) => a.name.localeCompare(b.name)))}
          onDone={resolving.done}
        />
      )}

      {tab !== mode && (
      <div role="tablist" aria-label={t('tabsLabel')} className="flex gap-6 border-b border-gray-200">
        {(['payments', 'documents'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => changeTab(k)}
            className={`-mb-px border-b-2 px-0.5 pb-2 text-sm ${tab === k ? 'border-brand-600 font-medium text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
          >
            {k === 'payments' ? t('paymentsHeading') : t('docsTitle')}
          </button>
        ))}
      </div>
      )}

      {tab === 'payments' && (
        <>
      {/* ── Totals ── */}
      <div className="grid grid-cols-2 divide-x divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white sm:grid-cols-4 [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-gray-100 sm:[&>*:nth-child(n+3)]:border-t-0">
        <Stat label={t('statTotal')} value={money(totals.total)} />
        <Stat label={t('statPaid')} value={money(totals.paid)} />
        <Stat label={t('statOutstanding')} value={money(totals.outstanding)} />
        <Stat
          label={t('statOverdue')}
          value={totals.overdueCount === 0 ? t('none') : `${totals.overdueCount} · ${money(totals.overdueAmount)}`}
          tone={totals.overdueCount > 0 ? 'bad' : undefined}
        />
      </div>

      {/* ── Payments ── */}
      <section className="rounded-2xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="flex items-center gap-2 text-2xl text-gray-900">{t('paymentsHeading')}<InfoTip text={tip('payPayments')} /></h2>
            <div role="group" aria-label={t('paymentsView')} className="flex gap-1">
              {(['list', 'calendar'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => changeView(v)}
                  className={`rounded-full border px-3 py-1 text-xs ${view === v ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
                >
                  {v === 'list' ? t('viewList') : t('viewCalendar')}
                </button>
              ))}
            </div>
            {view === 'list' && vendorGroups.length > 1 && (
              <button
                type="button"
                className="rounded-full px-2.5 py-1 text-xs text-gray-500 hover:text-gray-800"
                onClick={() => setOpenVendors(allVendorsOpen ? new Set() : new Set(vendorGroups.map((g) => g.key)))}
              >
                {allVendorsOpen ? t('closeAll') : t('openAll')}
              </button>
            )}
          </div>
          {!importing && (
            <div className="flex items-center gap-2">
              <input
                ref={importInput}
                type="file"
                accept="application/pdf,.pdf"
                hidden
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null
                  e.target.value = ''
                  void startImport(f)
                }}
              />
              <button onClick={() => importInput.current?.click()} className={btn + ' !py-1.5 !text-sm'}>{t('addPaymentFromPdf')}</button>
              <button onClick={() => { setShowAdd(true); setEditingId(null) }} className={btnPrimary}>+ {t('addPayment')}</button>
            </div>
          )}
        </div>

        {importing?.stage === 'reading' && (
          <p role="status" className="border-b border-gray-100 bg-gray-50 px-4 py-3 text-sm text-gray-600">
            {t.rich('readingFile', { name: importing.fileName, b: (c) => <strong>{c}</strong> })}
          </p>
        )}
        {importing?.stage === 'review' && (
          <PdfImportReview staged={importing.staged} currency={currency} eventDate={eventDate} busy={busy === 'import'} onSave={saveImport} onCancel={cancelImport} />
        )}

        {sorted.length === 0 && !importing && (
          <p className="px-4 py-6 text-sm text-gray-400">{t('noPaymentsYet')}</p>
        )}

        {view === 'list' ? (
          <div>
            {vendorGroups.map((g) => {
              // A group with a payment being edited / marked paid / deleted stays open so its form can't be hidden.
              const busyHere = g.payments.some((p) => p.id === payingId || p.id === confirmDeleteId)
              const open = openVendors.has(g.key) || busyHere
              const unpaid = g.payments.filter((p) => !p.paid_at)
              const overdue = unpaid.filter((p) => paymentStatus(p).kind === 'overdue').length
              const outstanding = paymentTotals(g.payments).outstanding
              const nextDue = unpaid[0]?.due_date
              const receiptCount = g.payments.reduce((n, p) => n + (docsByPayment.get(p.id)?.length ?? 0), 0)
              const panelId = `vendor-${g.key.replace(/[^a-z0-9]/gi, '')}`
              return (
                <section key={g.key} className="border-b border-gray-100 last:border-b-0">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={panelId}
                    disabled={busyHere}
                    onClick={() => toggleVendor(g.key)}
                    className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 text-left hover:bg-gray-50 disabled:cursor-default disabled:hover:bg-transparent"
                  >
                    <span aria-hidden className={`text-gray-400 text-xs transition-transform ${open ? 'rotate-90' : ''}`}>▶</span>
                    <span className="min-w-0 flex-1 text-sm font-medium text-gray-900 truncate">{g.name}</span>
                    <span className="text-xs text-gray-500">
                      {t('paymentCount', { count: g.payments.length })}
                      {receiptCount > 0 && t('fileCount', { count: receiptCount })}
                    </span>
                    {overdue > 0 && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700">{t('overdueCount', { count: overdue })}</span>}
                    <span className="text-xs tabular-nums text-gray-500">
                      {unpaid.length === 0 ? t('allPaid') : `${t('amountLeft', { amount: money(outstanding) })}${nextDue ? t('nextDue', { date: formatDateNoWeekday(nextDue, locale) }) : ''}`}
                    </span>
                  </button>
                  {open && (
                    <ul id={panelId} className="divide-y divide-gray-100 border-t border-gray-100 bg-white">
                      {g.payments.map((p) => renderPayment(p, false))}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
        ) : (
          <CalendarView payments={payments} eventDate={eventDate} currency={currency} money={money} renderPayment={renderPayment} vendorOf={vendorOf} />
        )}
      </section>

      {showAdd && (
        <SidePanel title={t('addPayment')} onClose={() => setShowAdd(false)} closeLabel={t('cancel')} locked={busy === 'new'}>
          <PaymentForm submitLabel={t('addPayment')} busy={busy === 'new'} onSubmit={(v) => savePayment(null, v)} onSubmitSplit={saveSplitNew} currency={currency} onCancel={() => setShowAdd(false)} />
        </SidePanel>
      )}
      {editing && (
        <SidePanel title={t('editPayment')} onClose={() => setEditingId(null)} closeLabel={t('cancel')} locked={busy === editing.id}>
          <PaymentForm
            initial={{ ...editing, vendor_name: vendorOf(editing) }}
            submitLabel={t('save')}
            busy={busy === editing.id}
            onSubmit={(v, pdf) => savePayment(editing.id, v, pdf)}
            onCancel={() => setEditingId(null)}
            fill={{ teamId, projectId, currency, eventDate }}
          />
        </SidePanel>
      )}
      {splitting && (
        <SidePanel title={t('splitPaymentTitle', { label: splitting.label })} onClose={() => setSplittingId(null)} closeLabel={t('cancel')} locked={busy === splitting.id}>
          <div className="space-y-3">
            <p className="text-sm text-gray-600">{vendorOf(splitting)} · {money(splitting.amount)}</p>
            <SplitEditor rows={splitRows} onChange={setSplitRows} total={splitting.amount} currency={currency} />
            {splitError && <p role="alert" className="text-xs text-red-600">{splitError}</p>}
            <div className="flex gap-2">
              <button type="button" onClick={() => saveSplit(splitting)} disabled={busy === splitting.id} className={btnPrimary}>{busy === splitting.id ? t('saving') : t('splitConfirm')}</button>
              <button type="button" onClick={() => setSplittingId(null)} disabled={busy === splitting.id} className={btn + ' !py-1.5 !text-sm'}>{t('cancel')}</button>
            </div>
          </div>
        </SidePanel>
      )}
      {transporting && (
        <SidePanel title={t('addTransportCharge')} onClose={() => setTransportForId(null)} closeLabel={t('cancel')} locked={busy === transporting.id}>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              void saveTransport(transporting)
            }}
          >
            <p className="text-sm text-gray-600">{vendorOf(transporting)}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label htmlFor="transport-amount" className="mb-0.5 block text-[11px] text-gray-500">{t('fieldAmount')}</label>
                <input id="transport-amount" value={transportAmount} onChange={(e) => setTransportAmount(e.target.value)} inputMode="decimal" autoFocus className={`${input} w-full`} />
              </div>
              <div>
                <label htmlFor="transport-due" className="mb-0.5 block text-[11px] text-gray-500">{t('fieldDueDate')}</label>
                <DateField id="transport-due" value={transportDue} onChange={setTransportDue} className={input} />
              </div>
            </div>
            {transportError && <p role="alert" className="text-xs text-red-600">{transportError}</p>}
            <div className="flex gap-2">
              <button type="submit" disabled={busy === transporting.id} className={btnPrimary}>{busy === transporting.id ? t('saving') : t('addPayment')}</button>
              <button type="button" onClick={() => setTransportForId(null)} disabled={busy === transporting.id} className={btn + ' !py-1.5 !text-sm'}>{t('cancel')}</button>
            </div>
          </form>
        </SidePanel>
      )}
      {attaching && (
        <SidePanel title={t('attachReceiptFor', { label: attaching.label })} onClose={() => setAttachingFor(null)} closeLabel={t('cancel')}>
          <UploadForm
            teamId={teamId}
            projectId={projectId}
            fixedKind="receipt"
            paymentId={attaching.id}
            vendorName={vendorOf(attaching)}
            defaultLabel={t('receiptDefaultLabel', { label: attaching.label })}
            onUploaded={(doc) => { onUploaded(doc); setFilesOpen((prev) => new Set(prev).add(attaching.id)) }}
            onCancel={() => setAttachingFor(null)}
            onError={setError}
          />
        </SidePanel>
      )}

        </>
      )}

      {/* ── Contracts & other documents (versions, search, edit). Also lists the files attached to payments, under their vendor. ── */}
      {tab === 'documents' && (
      <DocumentsSection
        teamId={teamId}
        projectId={projectId}
        documents={documents}
        payments={payments}
        setDocuments={setDocuments}
        onError={setError}
        onImportPayments={importing ? undefined : importFromDocument}
        vendorChoices={projectVendors}
        threads={threads}
        notes={notes}
        canLinkVendor={canLinkVendor}
      />
      )}
    </div>
    </TeamVendorNamesContext.Provider>
    </PaymentLabelsContext.Provider>
  )
}

function chipTone(status: ReturnType<typeof paymentStatus>): string {
  if (status.kind === 'paid') return 'bg-green-50 text-green-700'
  if (status.kind === 'overdue') return 'bg-red-50 text-red-700'
  return status.days <= 7 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-600'
}

/** Month grid of payments by due date. Clicking a day shows its payments with the same row as the list. Read-only otherwise: due dates can't be dragged. */
function CalendarView({
  payments,
  eventDate,
  currency,
  money,
  renderPayment,
  vendorOf,
}: {
  payments: DbProjectPayment[]
  eventDate: string | null
  currency: string
  money: (n: number) => string
  renderPayment: (p: DbProjectPayment, showVendor?: boolean) => React.ReactNode
  vendorOf: (p: DbProjectPayment) => string
}) {
  const t = useTranslations('Pay')
  const locale = useLocale() as Locale
  const today = todayIso()
  const [ym, setYm] = useState(() => initialCalendarMonth(payments, today))
  const [selected, setSelected] = useState<string | null>(null)

  const [y, m] = ym.split('-').map(Number)
  const weeks = useMemo(() => monthGrid(y, m - 1), [y, m])
  const byDay = useMemo(() => {
    const map = new Map<string, DbProjectPayment[]>()
    for (const p of sortPayments(payments)) map.set(p.due_date, [...(map.get(p.due_date) ?? []), p])
    return map
  }, [payments])

  const inMonth = payments.filter((p) => p.due_date.startsWith(ym))
  const selectedPayments = selected ? byDay.get(selected) ?? [] : []

  const tc = useTranslations('Common')
  const chipMoney = (n: number) => new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n)
  const go = (target: string) => { setYm(target); setSelected(null) }
  const summary = inMonth.length === 0 ? t('nothingDueMonth') : t('dueSummary', { count: inMonth.length, amount: money(sumAmounts(inMonth.map((p) => p.amount))) })

  // Same look as the calendar on the planner home page.
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-100 px-4 py-2">
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => go(shiftMonth(ym, -1))} className={navBtn} aria-label={tc('previousMonth')}>←</button>
          <p className="min-w-28 text-center text-sm font-medium text-gray-900">{monthLabel(ym, locale)}</p>
          <button type="button" onClick={() => go(shiftMonth(ym, 1))} className={navBtn} aria-label={tc('nextMonth')}>→</button>
          <button type="button" onClick={() => go(today.slice(0, 7))} className="ml-1 rounded-full px-2.5 py-1 text-xs text-gray-500 hover:text-gray-800">{tc('today')}</button>
        </div>
        <p className="ml-auto text-xs text-gray-500">{summary}</p>
      </div>

      <div className="grid grid-cols-7 border-b border-gray-100 text-center text-[11px] text-gray-400">
        {weekdayLabels(locale).map((d) => <div key={d} className="py-2 text-xs">{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {weeks.flat().map((cell) => {
          const ps = byDay.get(cell.iso) ?? []
          const isToday = cell.iso === today
          const isSelected = cell.iso === selected
          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => setSelected(isSelected ? null : cell.iso)}
              aria-pressed={isSelected}
              aria-label={t('dayAria', { date: formatDate(cell.iso, locale), payments: ps.length ? t('dayPayments', { count: ps.length }) : '', event: cell.iso === eventDate ? t('eventDay') : '' })}
              className={`min-h-24 border-b border-r border-gray-100 p-1.5 text-left align-top sm:min-h-36 ${cell.inMonth ? 'bg-white' : 'bg-gray-50/70'} ${isSelected ? 'ring-2 ring-inset ring-brand-600' : 'hover:bg-gray-50'}`}
            >
              <span className="flex items-center gap-1">
                <span className={isToday ? 'inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs text-white' : `text-xs ${cell.inMonth ? 'text-gray-700' : 'text-gray-300'}`}>
                  {cell.day}
                </span>
                {cell.iso === eventDate && <span className="rounded-lg bg-purple-100 px-1 text-[10px] text-purple-700">{t('event')}</span>}
              </span>
              <span className="mt-1 block divide-y divide-gray-300/60 overflow-hidden rounded-md">
                {ps.slice(0, 3).map((p) => (
                  <span key={p.id} title={`${vendorOf(p)} — ${p.label}: ${money(p.amount)}`} className={`block px-1.5 py-1 leading-tight ${chipTone(paymentStatus(p))}`}>
                    <span className="flex items-baseline gap-1 text-[11px]">
                      <span className="shrink-0 font-semibold tabular-nums">{chipMoney(p.amount)}</span>
                      <span className="truncate">{vendorOf(p)}</span>
                    </span>
                    <span className="hidden truncate text-[10px] opacity-75 sm:block">{p.label}</span>
                  </span>
                ))}
              </span>
              {ps.length > 3 && <span className="mt-0.5 block px-1 text-[10px] text-gray-500">{t('moreCount', { count: ps.length - 3 })}</span>}
            </button>
          )
        })}
      </div>

      <p className="px-4 py-1.5 text-[11px] text-gray-400">
        {t.rich('calendarLegend', { g: (c) => <span className="text-green-700">{c}</span>, r: (c) => <span className="text-red-700">{c}</span>, a: (c) => <span className="text-amber-700">{c}</span> })}
      </p>

      {selected && (
        <div className="border-t border-gray-100">
          <p className="bg-gray-50 px-4 py-2 text-xs font-medium text-gray-600">
            {formatDate(selected, locale)}{selectedPayments.length === 0 ? t('noPaymentsDue') : ''}
          </p>
          {selectedPayments.length > 0 && <ul className="divide-y divide-gray-100">{selectedPayments.map((p) => renderPayment(p))}</ul>}
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'bad' }) {
  return (
    <div className="px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`mt-0.5 font-serif font-semibold text-2xl tabular-nums lining-nums ${tone === 'bad' ? 'text-red-600' : 'text-gray-900'}`}>{value}</p>
    </div>
  )
}

/** A "⋯" menu (native <details>): closes when an item is picked, or on a click elsewhere. */
function RowMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.removeAttribute('open')
    }
    document.addEventListener('click', onDoc)
    return () => document.removeEventListener('click', onDoc)
  }, [])
  return (
    <details ref={ref} className="relative">
      <summary aria-label={label} title={label} className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 [&::-webkit-details-marker]:hidden">⋯</summary>
      <div className="absolute right-0 z-20 mt-1 flex w-48 flex-col rounded-xl border border-gray-200 bg-white p-1 shadow-lg" onClick={() => ref.current?.removeAttribute('open')}>
        {children}
      </div>
    </details>
  )
}

function MenuItem({ onClick, danger = false, children }: { onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-lg px-3 py-1.5 text-left text-sm ${danger ? 'text-red-700 hover:bg-red-50' : 'text-gray-700 hover:bg-gray-50'}`}>
      {children}
    </button>
  )
}

function StatusPill({ status }: { status: ReturnType<typeof paymentStatus> }) {
  const t = useTranslations('Pay')
  const locale = useLocale() as Locale
  const base = 'min-w-[7rem] whitespace-nowrap rounded-full px-2.5 py-0.5 text-center text-xs font-medium'
  if (status.kind === 'paid') return <span className={`${base} bg-green-50 text-green-700`}>{t('statusPaid', { date: formatDateNoWeekday(status.paidAt, locale) })}</span>
  if (status.kind === 'overdue') return <span className={`${base} bg-red-50 text-red-700`}>{t('statusOverdue', { count: status.days })}</span>
  if (status.days === 0) return <span className={`${base} bg-amber-50 text-amber-700`}>{t('statusDueToday')}</span>
  return <span className={`${base} ${status.days <= 7 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>{t('statusDueIn', { count: status.days })}</span>
}

