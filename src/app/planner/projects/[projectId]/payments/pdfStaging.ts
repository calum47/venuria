import { checkPdf } from '@/lib/payments'
import type { ExtractionResult } from '@/lib/pdfPayments'
import { copyPdfObject, extractPaymentsFromPdf, removeStagedPdf, uploadDocumentObject } from '@/lib/supabase/paymentQueries'
import type { DbDocumentKind, DbProjectDocument } from '@/types/db'
import { errMsg } from './documentUi'
import type { Tr } from '@/i18n/types'

/**
 * A PDF that is uploaded to the bucket (so it can be read server-side, whatever its size) but has
 * no database row yet. Until the person presses Save it is only a file: Cancel removes it.
 */
export type StagedPdf = {
  path: string
  size: number
  fileName: string
  /** null when reading failed — the PDF is still staged so the details can be typed by hand. */
  result: ExtractionResult | null
  /** Why reading failed, in words for the person. */
  readError: string | null
  /** Set when the PDF came from a vendor's document: the vendor box is filled with this, and the type defaults to the document's. */
  vendorName?: string | null
  kind?: DbDocumentKind
}

/** Validates, uploads, then reads. Throws only when the file is unusable or cannot be uploaded. */
export async function stagePdf(file: File, teamId: string, projectId: string, t: Tr): Promise<StagedPdf> {
  const problem = await checkPdf(file, t)
  if (problem) throw new Error(problem)
  const path = await uploadDocumentObject(teamId, projectId, file, t)
  try {
    const result = await extractPaymentsFromPdf(path, t)
    return { path, size: file.size, fileName: file.name, result, readError: null }
  } catch (e) {
    return { path, size: file.size, fileName: file.name, result: null, readError: errMsg(e, t('somethingWrong')) }
  }
}

/**
 * "Add payments from this document" on a vendor's PDF: works on a COPY of the file (the review's Save/Cancel
 * attach or delete the staged file, and the vendor's own document must never be touched), then reads it like
 * any uploaded PDF. The vendor on every payment is the vendor who sent the document, not what the model read.
 */
export async function stageFromDocument(doc: DbProjectDocument, t: Tr): Promise<StagedPdf> {
  const path = await copyPdfObject(doc.storage_path)
  const base = { path, size: doc.size_bytes, fileName: doc.label, vendorName: doc.vendor_name, kind: doc.kind }
  try {
    const result = await extractPaymentsFromPdf(path, t)
    const vendor = doc.vendor_name?.trim()
    return {
      ...base,
      result: vendor ? { ...result, payments: result.payments.map((p) => ({ ...p, vendor })) } : result,
      readError: null,
    }
  } catch (e) {
    return { ...base, result: null, readError: errMsg(e, t('somethingWrong')) }
  }
}

/** Removes a staged copy that will not be used. */
export const dropStaged = (path: string) => removeStagedPdf(path)

export const fileLabel = (fileName: string) => fileName.replace(/\.pdf$/i, '')
