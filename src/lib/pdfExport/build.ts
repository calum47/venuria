import { jsPDF } from 'jspdf'
import autoTable, { type CellDef } from 'jspdf-autotable'
import { zoneAreaM2 } from '@/lib/zones'
import { lineTotal } from '@/lib/tableSetting'
import { clockLabel } from '@/lib/dayOf'
import { INTL_TAG } from '@/i18n/config'
import { chairsClockwise, drawPlan, drawTableCloseup, tableHeading, tablesOfRoom, type SeatState } from './plan'
import { formatDateLong, pdfText } from './text'
import type { PdfExportData, PdfGuest, PdfOptions } from './types'
import { BRAND_HEIGHT_PT, DEFAULT_PDF_STYLE, LOGO_HEIGHT_PT, LOGO_MAX_ASPECT, SPACING_FACTOR, fontOption, hexToRgb } from './style'

const M = 44 // page margin, pt
const TOP = 62 // first line under the running header
const FOOT = 58 // space kept free at the bottom for the footer
const P_W = 595.28
const P_H = 841.89

type Doc = jsPDF & { lastAutoTable?: { finalY: number } }
type RGB = [number, number, number]

function hexRgb(hex: string): RGB {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [99, 102, 241]
}

const KNOWN_CATEGORIES = new Set(['tables', 'chairs', 'plates', 'cutlery', 'glassware', 'candles', 'flowers', 'decorations'])

/** Builds the PDF in memory. Works in the browser and in Node. */
export function buildProjectPdf(data: PdfExportData, opts: PdfOptions): jsPDF {
  const { t, locale } = opts
  const AGE_LABEL = { adult: t('ageAdult'), teen: t('ageTeen'), child: t('ageChild'), baby: t('ageBaby') } as const
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' }) as Doc
  const style = opts.style ?? DEFAULT_PDF_STYLE
  const fontInfo = fontOption(style.font)
  let F = 'helvetica'
  if (fontInfo.files && opts.fonts) {
    doc.addFileToVFS(`${fontInfo.key}-normal.ttf`, opts.fonts.normal)
    doc.addFont(`${fontInfo.key}-normal.ttf`, fontInfo.key, 'normal')
    doc.addFileToVFS(`${fontInfo.key}-bold.ttf`, opts.fonts.bold)
    doc.addFont(`${fontInfo.key}-bold.ttf`, fontInfo.key, 'bold')
    F = fontInfo.key
  }
  const accent = hexToRgb(style.accent)
  const k = style.baseSize / 9 // body text scale (the layout is drawn at 9 pt)
  const sp = SPACING_FACTOR[style.spacing]
  const T = (n: number) => (style.titleSize * n) / 15 // heading sizes keep their ratio to the 15 pt title
  const B = (n: number) => Math.round(n * k * 2) / 2
  const lineSp = style.spacing === 'compact' ? 0.95 : style.spacing === 'roomy' ? 1.3 : 1 // gentler than cell padding: lines must never touch
  const LH = (n: number) => n * k * lineSp // line pitch / gap
  const W = (n: number) => n * k // fixed column widths grow with the text
  const PAD = (n: number) => n * sp

  const INK: RGB = [33, 31, 34]
  const MUTED: RGB = [118, 113, 118]
  const FAINT: RGB = [168, 163, 166]
  const RULE: RGB = [226, 222, 218]
  const CARD: RGB = [250, 248, 246]
  const AMBER: RGB = [158, 92, 0]
  /** The accent mixed with white. */
  const tint = (f: number): RGB => [0, 1, 2].map((i) => Math.round(255 - (255 - accent[i]) * f)) as RGB

  let usedFirst = false
  const newPage = (orientation: 'l' | 'p') => {
    if (!usedFirst) {
      usedFirst = true
      if (orientation === 'p') {
        // jsPDF starts landscape here; swap the first page's size instead of adding a blank one.
        doc.deletePage(1)
        doc.addPage('a4', 'p')
      }
      return
    }
    doc.addPage('a4', orientation)
  }
  const pageW = () => doc.internal.pageSize.getWidth()
  const pageH = () => doc.internal.pageSize.getHeight()
  const bottom = () => pageH() - FOOT

  // Sections in order with the page they start on: for the contents list on the cover and the running header.
  const starts: { label: string; page: number }[] = []
  const beginSection = (label: string) => starts.push({ label, page: doc.getNumberOfPages() })
  const sectionOfPage = (page: number) => {
    let label = ''
    for (const st of starts) if (st.page <= page) label = st.label
    return label
  }

  /** Cuts a line to `width`, ending with an ellipsis. */
  const fit = (text: string, width: number): string => {
    if (doc.getTextWidth(text) <= width) return text
    let s = text
    while (s.length > 1 && doc.getTextWidth(`${s}…`) > width) s = s.slice(0, -1)
    return `${s.trimEnd()}…`
  }
  /** Wraps to at most `max` lines; the last one ends with an ellipsis when the text is longer. */
  const wrap = (text: string, width: number, max: number): string[] => {
    const all = doc.splitTextToSize(text, width) as string[]
    if (all.length <= max) return all
    const lines = all.slice(0, max)
    lines[max - 1] = fit(`${lines[max - 1]} ${all.slice(max).join(' ')}`, width)
    return lines
  }
  const label = (text: string, x: number, y: number, o: { size?: number; color?: RGB; align?: 'left' | 'center' | 'right'; space?: number } = {}) => {
    doc.setFont(F, 'bold')
    doc.setFontSize(o.size ?? B(6.5))
    doc.setTextColor(...(o.color ?? MUTED))
    doc.text(pdfText(text).toUpperCase(), x, y, { align: o.align ?? 'left', charSpace: o.space ?? 1.2 })
  }

  /** Section title: a small label above, the title in a large light weight, and a short accent rule. Returns the y where content can start. */
  const pageTitle = (eyebrow: string, title: string, x = M, maxW = pageW() - 2 * M, compact = false): number => {
    const size = Math.min(34, T(15) * (compact ? 1.2 : 1.5))
    if (compact) {
      doc.setFont(F, 'normal')
      doc.setFontSize(size)
      doc.setTextColor(...INK)
      doc.text(fit(pdfText(title), maxW), x, TOP + 8 + size * 0.8)
      doc.setFillColor(...accent)
      doc.rect(x, TOP + 8 + size * 0.8 + 7, 22, 1.4, 'F')
      return TOP + 8 + size * 0.8 + 24
    }
    if (eyebrow) label(eyebrow, x, TOP + 4, { color: accent, space: 1.6 })
    doc.setFont(F, 'normal')
    doc.setFontSize(size)
    doc.setTextColor(...INK)
    const ty = TOP + (eyebrow ? 14 : 6) + size * 0.85
    doc.text(fit(pdfText(title), maxW), x, ty)
    doc.setFillColor(...accent)
    doc.rect(x, ty + 10, 26, 1.4, 'F')
    return ty + 32
  }

  /** Slim row of figures: a big number over a small label, separated by hairlines. Returns the height used. */
  const figures = (items: { label: string; value: string }[], x: number, y: number, width: number, align: 'left' | 'center' = 'left') => {
    const cw = width / items.length
    const h = 34 + LH(8)
    items.forEach((it, i) => {
      const cx = x + i * cw
      const tx = align === 'center' ? cx + cw / 2 : cx + (i === 0 ? 0 : 14)
      if (i > 0) {
        doc.setDrawColor(...RULE)
        doc.setLineWidth(0.5)
        doc.line(cx, y + 2, cx, y + h - 2)
      }
      doc.setFont(F, 'normal')
      doc.setFontSize(B(21))
      doc.setTextColor(...accent)
      doc.text(it.value, tx, y + 20, { align: align === 'center' ? 'center' : 'left' })
      doc.setFont(F, 'bold')
      doc.setFontSize(B(6))
      doc.setTextColor(...MUTED)
      doc.text(fit(pdfText(it.label).toUpperCase(), cw - 16), tx, y + 20 + LH(11), { align: align === 'center' ? 'center' : 'left', charSpace: 0.9 })
    })
    return h
  }

  /** Shared look of every table: no fills, a small-caps header over an accent line, hairlines between rows. */
  const tableLook = (fontSize: number, padding: number) => ({
    theme: 'plain' as const,
    styles: { font: F, fontSize, cellPadding: { top: padding, bottom: padding, left: 3, right: 3 }, textColor: INK, lineColor: RULE, lineWidth: { bottom: 0.4 }, valign: 'middle' as const },
    headStyles: { font: F, fontStyle: 'bold' as const, fontSize: B(6.5), textColor: MUTED, lineColor: accent, lineWidth: { bottom: 0.9 }, cellPadding: { top: 3, bottom: 5, left: 3, right: 3 } },
  })
  const groupRow = (text: string, cols: number): CellDef[] => [
    {
      content: pdfText(text).toUpperCase(),
      colSpan: cols,
      styles: { fontStyle: 'bold', fontSize: B(7), textColor: accent, lineWidth: 0, cellPadding: { top: PAD(9), bottom: PAD(2), left: 3, right: 3 } },
    },
  ]
  const head = (cols: string[]): CellDef[][] => [cols.map((c) => ({ content: pdfText(c).toUpperCase() }))]

  // ── 0. Cover ───────────────────────────────────────────────────────────────
  const withCover = opts.sections.cover !== false
  if (withCover) {
    newPage('p')
    beginSection('')
    drawCover()
  }

  const rooms = data.rooms.filter((r) => opts.roomIds.includes(r.id))
  const catalog = data.catalog
  const guestById = new Map(data.guests.map((g) => [g.id, g]))
  const seatOfGuest = new Map(data.assignments.map((a) => [a.guestId, a.layoutObjectId]))
  const objectById = new Map(data.objects.map((o) => [o.id, o]))

  /** table object id → heading, per room numbering (matches the plan labels). */
  const headingByTableId = new Map<string, string>()
  for (const room of data.rooms) {
    tablesOfRoom(room.id, data.objects, catalog).forEach((tb, i) => headingByTableId.set(tb.id, tableHeading(tb, i, t)))
  }
  const tableOfChair = (chairId: string): string | null => {
    const chair = objectById.get(chairId)
    return chair?.isChairFor ?? (headingByTableId.has(chairId) ? chairId : null)
  }
  /** "Table 8 · Seat 3": the seat number counts clockwise from the top, like the numbers in the table close-ups. */
  const seatLabelForGuest = (g: PdfGuest): string => {
    const seat = seatOfGuest.get(g.id)
    const name = tableNameForGuest(g)
    if (!seat || !name) return name
    const tb = tableOfChair(seat)
    const tableObj = tb ? objectById.get(tb) : null
    const n = tableObj ? chairsClockwise(tableObj, data.objects).findIndex((c) => c.id === seat) : -1
    return n >= 0 ? `${name} · ${t('seatNo', { n: n + 1 })}` : name
  }
  const tableNameForGuest = (g: PdfGuest): string => {
    const seat = seatOfGuest.get(g.id)
    if (!seat) return ''
    const tb = tableOfChair(seat)
    return tb ? (headingByTableId.get(tb) ?? '') : ''
  }

  // ── 1. Floor plans ─────────────────────────────────────────────────────────
  if (opts.sections.plans) {
    for (const [ri, room] of rooms.entries()) {
      newPage('l')
      if (ri === 0) beginSection(t('tocPlans'))
      const objs = data.objects.filter((o) => o.roomId === room.id)
      const zones = data.zones.filter((z) => z.roomId === room.id)
      const top = pageTitle(t('tocPlans'), room.name)

      const sideW = 150
      const sideX = pageW() - M - sideW
      drawPlan(doc, room, objs, catalog, zones, { x: M, y: top, w: sideX - M - 28, h: bottom() - top - 22 }, F)

      const tables = tablesOfRoom(room.id, data.objects, catalog)
      const chairs = objs.filter((o) => o.isChairFor || catalog[o.catalogItemId]?.category === 'chairs').length
      // Side column: the room's figures, the zone legend and the table notes, set between hairlines.
      doc.setDrawColor(...RULE)
      doc.setLineWidth(0.5)
      doc.line(sideX - 14, top, sideX - 14, bottom())
      let y = top + 2
      y +=
        figures(
          [
            { label: t('statTables'), value: String(tables.length) },
            { label: t('statChairs'), value: String(chairs) },
          ],
          sideX,
          y,
          sideW,
        ) + LH(16)

      if (zones.length > 0) {
        label(t('zones'), sideX, y)
        y += LH(13)
        doc.setFont(F, 'normal')
        doc.setFontSize(B(8.5))
        for (const z of zones) {
          const [r, g, b] = hexRgb(z.color)
          doc.setFillColor(r, g, b)
          doc.circle(sideX + 3.5, y - 2.5, 3.5, 'F')
          const area = t('sqm', { area: zoneAreaM2(z).toFixed(1) })
          doc.setTextColor(...MUTED)
          doc.text(area, sideX + sideW, y, { align: 'right' })
          doc.setTextColor(...INK)
          doc.text(fit(pdfText(z.name), sideW - 18 - doc.getTextWidth(area) - 6), sideX + 14, y)
          y += LH(14)
        }
        y += LH(10)
      }

      const notes = tables
        .map((tb, i) => ({ h: tableHeading(tb, i, t), note: tb.tableNote?.trim() ?? '' }))
        .filter((n) => n.note)
      if (notes.length > 0) {
        label(t('tableNotes'), sideX, y)
        y += LH(13)
        let continued = false
        let cx = sideX
        let cw = sideW
        for (const n of notes) {
          doc.setFont(F, 'normal')
          doc.setFontSize(B(8))
          const lines = doc.splitTextToSize(pdfText(n.note), cw) as string[]
          const need = LH(11) * (lines.length + 1) + 4
          if (y + need > bottom()) {
            newPage('l')
            if (!continued) {
              continued = true
              cx = M
              cw = pageW() - 2 * M
              y = pageTitle(t('tableNotes'), t('tableNotesContinued', { room: room.name }))
            } else {
              y = TOP + 8
            }
          }
          doc.setFont(F, 'bold')
          doc.setFontSize(B(8))
          doc.setTextColor(...INK)
          doc.text(fit(pdfText(n.h), cw), cx, y)
          y += LH(11)
          doc.setFont(F, 'normal')
          doc.setTextColor(...MUTED)
          doc.text(lines, cx, y)
          y += lines.length * LH(11) + 4
        }
      }
    }
  }

  // ── 1b. Table close-ups: each table zoomed in, seats numbered, with who sits where, the setting and the note ─────
  if (opts.sections.tableViews) {
    const guestAtSeat = new Map<string, PdfGuest>()
    for (const a of data.assignments) {
      const g = guestById.get(a.guestId)
      if (g) guestAtSeat.set(a.layoutObjectId, g)
    }
    const GX = 18
    const GY = 16
    const COLS = 2
    const ROWS = 2
    let any = false

    type Entry = { kind: 'seat'; n: number; guest: PdfGuest | null } | { kind: 'head' } | { kind: 'extra'; guest: PdfGuest }
    type Card = {
      tb: (typeof data.objects)[number]
      idx: number
      heading: string
      chairs: ReturnType<typeof chairsClockwise>
      entries: Entry[]
      footer: { title: string; lines: string[] }[]
      wide: boolean
      seated: number
    }

    for (const room of rooms) {
      const tables = tablesOfRoom(room.id, data.objects, catalog)
      if (tables.length === 0) continue
      const fullW = pageW() - 2 * M
      const cardW1 = (fullW - GX * (COLS - 1)) / COLS
      // The first page of a room has the title block; continuation pages use the same so every page looks alike.
      const probeTop = TOP + 8 + Math.min(34, T(15) * 1.2) * 0.8 + 24
      const cardH = (bottom() - 14 - probeTop - GY * (ROWS - 1)) / ROWS

      // Build each table's content once, so the layout can decide which cards need the full width.
      doc.setFontSize(B(7.5))
      doc.setFont(F, 'normal')
      const settingText = (tb: (typeof tables)[number], chairCount: number): string => {
        const parts: string[] = []
        for (const line of tb.tableSetting?.items ?? []) {
          const item = catalog[line.catalogItemId]
          if (!item) continue
          const n = lineTotal(line, item.scope ?? null, chairCount)
          if (n > 0) parts.push(`${n} × ${pdfText(item.name)}`)
        }
        return parts.join('   ·   ')
      }
      const cards: Card[] = tables.map((tb, idx) => {
        const chairs = chairsClockwise(tb, data.objects)
        const extra = [...guestAtSeat.entries()].filter(([seat]) => seat === tb.id).map(([, g]) => g)
        const entries: Entry[] = chairs.map((c, i) => ({ kind: 'seat' as const, n: i + 1, guest: guestAtSeat.get(c.id) ?? null }))
        if (extra.length > 0) {
          entries.push({ kind: 'head' })
          for (const g of extra) entries.push({ kind: 'extra', guest: g })
        }
        const seated = chairs.filter((c) => guestAtSeat.has(c.id)).length + extra.length
        const footer: Card['footer'] = []
        const setting = settingText(tb, chairs.length)
        const labelW = (title: string) => {
          doc.setFont(F, 'bold')
          doc.setFontSize(B(5.8))
          return doc.getTextWidth(pdfText(title).toUpperCase()) + pdfText(title).length + 10
        }
        const wrapAt = (text: string, title: string) => {
          const lw = labelW(title)
          doc.setFont(F, 'normal')
          doc.setFontSize(B(7.5))
          return wrap(text, cardW1 - 28 - lw, 2)
        }
        if (setting) footer.push({ title: t('tableSetting'), lines: wrapAt(setting, t('tableSetting')) })
        const note = pdfText(tb.tableNote?.trim())
        if (note) footer.push({ title: t('colNotes'), lines: wrapAt(note, t('colNotes')) })
        const fh = footer.reduce((n, f) => n + f.lines.length * LH(10) + 5, 0)
        const listAvail = cardH - 44 - 12 - (fh > 0 ? fh + 8 : 0)
        const wide = entries.length > Math.floor(listAvail / 10)
        return { tb, idx, heading: tableHeading(tb, idx, t), chairs, entries, footer, wide, seated }
      })

      // Rows of one or two cards; a wide card takes a row to itself.
      const rowsOfCards: Card[][] = []
      let pending: Card[] = []
      for (const c of cards) {
        if (c.wide) {
          if (pending.length) rowsOfCards.push(pending)
          pending = []
          rowsOfCards.push([c])
        } else {
          pending.push(c)
          if (pending.length === COLS) {
            rowsOfCards.push(pending)
            pending = []
          }
        }
      }
      if (pending.length) rowsOfCards.push(pending)

      for (let r0 = 0; r0 < rowsOfCards.length; r0 += ROWS) {
        newPage('l')
        const first = r0 === 0
        if (!any) beginSection(t('tocTableViews'))
        any = true
        const top = pageTitle('', first ? room.name : t('tableViewsContinued', { room: room.name }), M, pageW() - 2 * M, true)
        rowsOfCards.slice(r0, r0 + ROWS).forEach((row, ri) => {
          row.forEach((card, ci) => {
            const wide = card.wide
            const cw = wide ? fullW : cardW1
            const cx = M + ci * (cardW1 + GX)
            const cy = top + ri * (cardH + GY)
            drawCard(card, cx, cy, cw, cardH)
          })
        })
      }
    }

    function drawCard(card: Card, cx: number, cy: number, cw: number, ch: number) {
      doc.setFillColor(...CARD)
      doc.roundedRect(cx, cy, cw, ch, 6, 6, 'F')
      // Header: the table's name, and how many of its seats are taken.
      doc.setTextColor(...INK)
      const seatedText = t('seatedOf', { seated: card.seated, total: card.chairs.length })
      doc.setFont(F, 'bold')
      doc.setFontSize(B(7.5))
      const sw = doc.getTextWidth(pdfText(seatedText))
      doc.setFont(F, 'normal')
      doc.setFontSize(Math.min(18, T(15) * 1.15))
      doc.text(fit(pdfText(card.heading), cw - 28 - sw - 12), cx + 14, cy + 25)
      doc.setFont(F, 'bold')
      doc.setFontSize(B(7.5))
      doc.setTextColor(...(card.seated >= card.chairs.length && card.chairs.length > 0 ? accent : MUTED))
      doc.text(pdfText(seatedText), cx + cw - 14, cy + 24, { align: 'right' })
      doc.setDrawColor(...RULE)
      doc.setLineWidth(0.5)
      doc.line(cx + 14, cy + 36, cx + cw - 14, cy + 36)

      // Footer blocks: table setting and note.
      const fh = card.footer.reduce((n, f) => n + f.lines.length * LH(10) + 5, 0)
      const bodyTop = cy + 44
      const bodyBottom = cy + ch - 12 - (fh > 0 ? fh + 8 : 0)
      if (fh > 0) {
        doc.setDrawColor(...RULE)
        doc.line(cx + 14, bodyBottom + 2, cx + cw - 14, bodyBottom + 2)
        let fy = bodyBottom + 8 + LH(8)
        for (const f of card.footer) {
          label(f.title, cx + 14, fy, { size: B(5.8), space: 1 })
          doc.setFont(F, 'bold')
          doc.setFontSize(B(5.8))
          const lw = doc.getTextWidth(pdfText(f.title).toUpperCase()) + pdfText(f.title).length + 10
          doc.setFont(F, 'normal')
          doc.setFontSize(B(7.5))
          doc.setTextColor(...INK)
          for (const line of f.lines) {
            doc.text(line, cx + 14 + lw, fy)
            fy += LH(10)
          }
          fy += 5
        }
      }

      // The drawing.
      const tItem = catalog[card.tb.catalogItemId]
      const longTable = !!tItem && Math.max(tItem.widthCm, tItem.depthCm) / Math.max(1, Math.min(tItem.widthCm, tItem.depthCm)) >= 2.5
      const drawW = (cw > 500 ? cw * (longTable ? 0.42 : 0.28) : cw * 0.44) - 6
      const states: SeatState[] = card.entries
        .filter((e): e is Extract<Entry, { kind: 'seat' }> => e.kind === 'seat')
        .map((e) => (!e.guest ? 'empty' : e.guest.vip ? 'vip' : 'seated'))
      drawTableCloseup(doc, card.tb, card.chairs, states, catalog, { x: cx + 12, y: bodyTop, w: drawW, h: bodyBottom - bodyTop }, card.heading, accent, F)

      // The list: seat number, name, then age and diet on the right.
      const lx0 = cx + 14 + drawW + 16
      const totalW = cx + cw - 14 - lx0
      const colsN = cw > 500 ? 2 : 1
      const perCol = Math.ceil(card.entries.length / colsN)
      const colW = (totalW - (colsN - 1) * 16) / colsN
      const pitch = Math.max(9.5, Math.min(LH(15), (bodyBottom - bodyTop - 4) / Math.max(1, perCol)))
      const fs = Math.max(6.5, Math.min(B(9), pitch * 0.72))
      card.entries.forEach((e, i) => {
        const col = Math.floor(i / perCol)
        const lx = lx0 + col * (colW + 16)
        const ly = bodyTop + 9 + (i % perCol) * pitch
        doc.setFontSize(fs)
        if (e.kind === 'head') {
          doc.setFont(F, 'bold')
          doc.setTextColor(...MUTED)
          doc.setFontSize(Math.max(6, fs - 1.5))
          doc.text(fit(pdfText(t('atTableNoChair')).toUpperCase(), colW), lx, ly, { charSpace: 0.6 })
          return
        }
        if (e.kind === 'seat') {
          doc.setFont(F, 'bold')
          doc.setTextColor(...(e.guest?.vip ? accent : MUTED))
          doc.text(String(e.n), lx + 10, ly, { align: 'right' })
        }
        const g = e.guest
        const nx = lx + (e.kind === 'seat' ? 17 : 8)
        const nameW = colW - (nx - lx)
        if (!g) {
          doc.setFont(F, 'normal')
          doc.setTextColor(...FAINT)
          doc.text(t('chairFree'), nx, ly)
          return
        }
        // Right side first: the short diet label (amber) and, for children and babies, the age group.
        const diet = pdfText(g.dietShort ?? g.dietary).replace(/\s+/g, ' ').trim()
        const age = g.ageGroup === 'child' || g.ageGroup === 'baby' ? AGE_LABEL[g.ageGroup] : ''
        doc.setFont(F, 'normal')
        doc.setFontSize(Math.max(6, fs - 1))
        let dietX = 0
        if (diet) {
          const d = fit(diet, nameW * 0.45)
          doc.setTextColor(...AMBER)
          doc.text(d, lx + colW, ly, { align: 'right' })
          dietX = lx + colW - doc.getTextWidth(d) - 3
        }
        doc.setFontSize(fs)
        doc.setFont(F, g.vip ? 'bold' : 'normal')
        doc.setTextColor(...INK)
        const dietW = diet ? lx + colW - dietX : 0
        const name = fit(pdfText(g.name), nameW - dietW - (diet ? 14 : 0) - (age ? doc.getTextWidth(` · ${age}`) : 0))
        doc.text(name, nx, ly)
        let endX = nx + doc.getTextWidth(name)
        if (age) {
          doc.setFont(F, 'normal')
          doc.setFontSize(Math.max(6, fs - 1))
          doc.setTextColor(...MUTED)
          doc.text(`· ${age}`, endX + 3, ly)
          endX += 3 + doc.getTextWidth(`· ${age}`)
        }
        // A faint dotted line leads the eye from the name to the diet.
        if (diet && dietX - endX > 10) {
          doc.setDrawColor(205, 195, 175)
          doc.setLineWidth(0.5)
          doc.setLineDashPattern([0.4, 2.2], 0)
          doc.line(endX + 5, ly - 1.5, dietX - 2, ly - 1.5)
          doc.setLineDashPattern([], 0)
        }
      })
    }

    if (!any) {
      newPage('l')
      beginSection(t('tocTableViews'))
      pageTitle('', t('tableViewsEmpty'), M, pageW() - 2 * M, true)
    }
  }

  // ── 2. Items and stock ─────────────────────────────────────────────────────
  if (opts.sections.items) {
    newPage('p')
    beginSection(t('itemsTitle'))
    let y = pageTitle('', t('itemsTitle'))
    doc.setFont(F, 'normal')
    doc.setFontSize(B(8))
    doc.setTextColor(...MUTED)
    const intro = doc.splitTextToSize(t('itemsIntro', { venue: pdfText(data.venueName) }), P_W - 2 * M) as string[]
    doc.text(intro, M, y)
    y += intro.length * LH(11) + 10
    const rows = data.itemRows
    if (rows.length === 0) {
      doc.setFontSize(B(10))
      doc.text(t('nothingPlaced'), M, y + 8)
    } else {
      // Rows grouped by category; `meta` keeps the data row of each body row for the shortfall styling.
      const body: CellDef[][] = []
      const meta: ((typeof rows)[number] | null)[] = []
      let lastCat = ''
      for (const r of rows) {
        if (r.category !== lastCat) {
          lastCat = r.category
          body.push(groupRow(KNOWN_CATEGORIES.has(r.category) ? t(`cat_${r.category}`) : t('cat_other'), 4))
          meta.push(null)
        }
        body.push([
          { content: pdfText(r.name) },
          { content: String(r.used) },
          { content: r.isStockTracked ? String(r.venueStock) : t('notTracked') },
          {
            content:
              r.shortfall > 0
                ? t('shortage', { count: r.shortfall }) +
                  (r.rentalAvailability.length > 0
                    ? t('availableFrom') + r.rentalAvailability.map((a) => `${pdfText(a.companyName)} (${a.quantity})`).join(', ')
                    : t('noRentalStock'))
                : '—',
          },
        ])
        meta.push(r)
      }
      autoTable(doc, {
        startY: y,
        margin: { left: M, right: M, top: TOP, bottom: FOOT },
        head: head([t('colItem'), t('colPlaced'), t('colVenueHas'), t('colToRent')]),
        body,
        rowPageBreak: 'avoid',
        ...tableLook(B(9), PAD(4.5)),
        columnStyles: { 1: { halign: 'right', cellWidth: W(52) }, 2: { halign: 'right', cellWidth: W(66) } },
        didParseCell: (h) => {
          if (h.section === 'head' && (h.column.index === 1 || h.column.index === 2)) h.cell.styles.halign = 'right'
          const r = h.section === 'body' ? meta[h.row.index] : null
          if (r && r.shortfall > 0 && h.column.index === 3) {
            h.cell.styles.textColor = AMBER
            h.cell.styles.fontStyle = 'bold'
          }
        },
      })
    }
  }

  // ── 3. VIPs & speeches: a card per person with their photo, full name, tags and notes ──────────
  if (opts.sections.vips) {
    newPage('l')
    beginSection(t('vipsTitle'))
    const top0 = pageTitle('', t('vipsTitle'))
    const rank = (g: PdfGuest) => (g.vip && g.speech ? 0 : g.vip ? 1 : 2)
    const people = data.guests
      .filter((g) => g.vip || g.speech)
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, INTL_TAG[locale]))
    if (people.length === 0) {
      doc.setFont(F, 'normal')
      doc.setFontSize(B(10))
      doc.setTextColor(...MUTED)
      doc.text(t('vipsEmpty'), M, top0 + 4)
    } else {
      const COLS = 3
      const gap = 14
      const cardW = (pageW() - 2 * M - gap * (COLS - 1)) / COLS
      const photo = 54
      const cardH = Math.max(102, 14 + LH(12) * 2 + 18 + LH(10) * 3 + LH(12) + 8)
      const rowsPerPage = Math.max(1, Math.floor((bottom() - 6 - top0 + gap) / (cardH + gap)))
      const perPage = COLS * rowsPerPage
      people.forEach((g, i) => {
        if (i > 0 && i % perPage === 0) {
          newPage('l')
        }
        const slot = i % perPage
        const top = (i >= perPage ? TOP + 2 : top0) + Math.floor(slot / COLS) * (cardH + gap)
        const x = M + (slot % COLS) * (cardW + gap)
        doc.setFillColor(...CARD)
        doc.roundedRect(x, top, cardW, cardH, 6, 6, 'F')

        // Photo, cropped square and clipped round; initials when there is none.
        const px = x + 14
        const py = top + 14
        const pic = opts.guestPhotos?.[g.id]
        if (pic) {
          doc.saveGraphicsState()
          doc.circle(px + photo / 2, py + photo / 2, photo / 2, null)
          doc.clip()
          doc.discardPath()
          doc.addImage(pic.dataUrl, pic.format, px, py, photo, photo, undefined, 'FAST')
          doc.restoreGraphicsState()
        } else {
          doc.setFillColor(...tint(0.13))
          doc.circle(px + photo / 2, py + photo / 2, photo / 2, 'F')
          const initials = g.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')
          doc.setFont(F, 'normal')
          doc.setFontSize(photo * 0.34)
          doc.setTextColor(...accent)
          doc.text(pdfText(initials), px + photo / 2, py + photo / 2, { align: 'center', baseline: 'middle' })
        }

        const tx = px + photo + 14
        const tw = x + cardW - 12 - tx
        // Full name (two lines at most).
        let y = top + 20
        doc.setFont(F, 'bold')
        doc.setFontSize(B(10))
        doc.setTextColor(...INK)
        for (const line of wrap(pdfText(g.name), tw, 2)) {
          doc.text(line, tx, y)
          y += LH(12)
        }

        // Tags.
        const tags = [g.vip ? { text: t('vip'), solid: true } : null, g.speech ? { text: t('speech'), solid: false } : null].filter(
          (x): x is { text: string; solid: boolean } => !!x,
        )
        doc.setFontSize(B(6.5))
        let tgx = tx
        const tgy = y - 5
        for (const tag of tags) {
          const w = doc.getTextWidth(pdfText(tag.text).toUpperCase()) + 12
          doc.setFillColor(...(tag.solid ? accent : tint(0.15)))
          doc.roundedRect(tgx, tgy, w, 11, 5.5, 5.5, 'F')
          doc.setTextColor(...(tag.solid ? ([255, 255, 255] as RGB) : accent))
          doc.text(pdfText(tag.text).toUpperCase(), tgx + w / 2, tgy + 7.6, { align: 'center', charSpace: 0.4 })
          tgx += w + 5
        }
        y = tgy + 11 + LH(10)

        // Details: the planner's notes (e.g. "Bride's brother"), then the table and diet along the bottom.
        const table = seatLabelForGuest(g)
        const diet = pdfText(g.dietShort ?? g.dietary).trim()
        const bottomLine = table || diet
        const room = Math.floor((top + cardH - (bottomLine ? 22 : 10) - y) / LH(10)) + 1
        const details = pdfText(g.notes ?? '').trim()
        if (details && room > 0) {
          doc.setFont(F, 'normal')
          doc.setFontSize(B(7.5))
          doc.setTextColor(...MUTED)
          for (const line of wrap(details, tw, Math.min(3, room))) {
            doc.text(line, tx, y)
            y += LH(10)
          }
        }
        if (bottomLine) {
          doc.setFont(F, 'bold')
          doc.setFontSize(B(7))
          const by = top + cardH - 11
          let bx = tx
          if (table) {
            doc.setTextColor(...INK)
            doc.text(fit(table, tw), bx, by)
            bx += doc.getTextWidth(table) + 8
          }
          if (diet && bx < tx + tw - 20) {
            doc.setFont(F, 'normal')
            doc.setTextColor(...AMBER)
            doc.text(fit(diet, tx + tw - bx), bx, by)
          }
        }
      })
    }
  }

  // ── 4. Guest list ──────────────────────────────────────────────────────────
  if (opts.sections.guests) {
    newPage('p')
    beginSection(t('guestListTitle'))
    const top = pageTitle('', t('guestListTitle'))
    const g = data.guests
    const count = (f: (x: PdfGuest) => boolean) => g.filter(f).length
    const statsH = figures(
      [
        { label: t('statGuests'), value: String(g.length) },
        { label: t('vip'), value: String(count((x) => x.vip)) },
        { label: t('statSpeeches'), value: String(count((x) => x.speech)) },
        { label: t('statChildren'), value: String(count((x) => x.ageGroup === 'child' || x.ageGroup === 'teen')) },
        { label: t('statBabies'), value: String(count((x) => x.ageGroup === 'baby')) },
        { label: t('statDietary'), value: String(count((x) => !!x.dietary?.trim())) },
      ],
      M,
      top - 6,
      P_W - 2 * M,
    )
    const sorted = [...g].sort((a, b) => a.name.localeCompare(b.name, INTL_TAG[locale]))
    const body: CellDef[][] = []
    const meta: (PdfGuest | null)[] = []
    let lastLetter = ''
    for (const x of sorted) {
      const letter = (pdfText(x.name).trim()[0] ?? '#').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
      if (letter !== lastLetter && sorted.length > 14) {
        lastLetter = letter
        body.push(groupRow(letter, 7))
        meta.push(null)
      }
      body.push([
        { content: pdfText(x.name) },
        { content: tableNameForGuest(x) },
        { content: pdfText(x.family) },
        { content: AGE_LABEL[x.ageGroup] },
        { content: [x.vip ? t('vip') : '', x.speech ? t('speech') : ''].filter(Boolean).join(' + ') },
        { content: pdfText(x.dietary) },
        { content: pdfText(x.notes) },
      ])
      meta.push(x)
    }
    autoTable(doc, {
      startY: top + statsH + 14,
      margin: { left: M, right: M, top: TOP, bottom: FOOT },
      head: head([t('colName'), t('colTable'), t('colFamily'), t('colGroup'), t('colVip'), t('colDietary'), t('colNotes')]),
      body,
      rowPageBreak: 'avoid',
      ...tableLook(B(8), PAD(3)),
      columnStyles: { 0: { fontStyle: 'bold' }, 1: { cellWidth: W(62) }, 3: { cellWidth: W(40) }, 4: { cellWidth: W(58) } },
      didParseCell: (h) => {
        if (h.section !== 'body' || !meta[h.row.index]) return
        const raw = (h.cell.raw as CellDef & { content?: string }).content
        if (h.column.index === 4 && raw) {
          h.cell.styles.fontStyle = 'bold'
          h.cell.styles.textColor = accent
        }
        if (h.column.index === 3 && raw === AGE_LABEL.adult) h.cell.styles.textColor = FAINT
        if (h.column.index === 5 && raw) h.cell.styles.textColor = AMBER
        if ((h.column.index === 2 || h.column.index === 6) && raw) h.cell.styles.textColor = MUTED
      },
    })
  }

  // ── Running header / footer ────────────────────────────────────────────────
  const logo = style.showLogo ? opts.logo : null
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)
    const w = doc.internal.pageSize.getWidth()
    const h = doc.internal.pageSize.getHeight()
    const isCover = withCover && p === 1

    if (!isCover) {
      // Header: the wedding and its date on the left, the section on the right, over one hairline.
      const left = pdfText(data.projectTitle).toUpperCase()
      doc.setFont(F, 'bold')
      doc.setFontSize(7)
      doc.setTextColor(...INK)
      doc.text(left, M, 28, { charSpace: 1.1 })
      const lw = doc.getTextWidth(left) + left.length * 1.1
      doc.setFont(F, 'normal')
      doc.setTextColor(...MUTED)
      doc.text(`   ${formatDateLong(data.eventDate, locale, t)}`, M + lw, 28)
      const section = sectionOfPage(p)
      if (section) label(section, w - M, 28, { size: 7, color: accent, align: 'right', space: 1.4 })
      doc.setDrawColor(...RULE)
      doc.setLineWidth(0.5)
      doc.line(M, 38, w - M, 38)
      doc.line(M, h - 48, w - M, h - 48)
    }

    // Footer. The Venuria mark is fixed at the bottom right and cannot be turned off; the page
    // number sits just left of it. The team logo takes the bottom left or centre (their choice);
    // when the left is free, the team name goes there.
    const brandH = BRAND_HEIGHT_PT
    let brandLeft: number
    if (opts.brandMark) {
      const bw = brandH * (opts.brandMark.widthPx / opts.brandMark.heightPx)
      brandLeft = w - M - bw
      doc.addImage(opts.brandMark.dataUrl, opts.brandMark.format, brandLeft, h - 14 - brandH, bw, brandH, undefined, 'FAST')
    } else {
      // Fallback if the image could not be loaded: the name is still printed.
      doc.setFont(F, 'bold')
      doc.setFontSize(11)
      doc.setTextColor(...accent)
      const tw = doc.getTextWidth('Venuria')
      brandLeft = w - M - tw
      doc.text('Venuria', brandLeft, h - 20)
    }
    if (!isCover) {
      doc.setFont(F, 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(...MUTED)
      doc.text(t('pageOf', { page: p, total }), brandLeft - 14, h - 22, { align: 'right' })
    }

    const logoSlot = logo && !isCover ? (style.logoPosition === 'bottom-left' ? 'left' : 'center') : null
    if (logo && logoSlot) {
      const aspect = Math.min(logo.widthPx / logo.heightPx, LOGO_MAX_ASPECT)
      const lh = LOGO_HEIGHT_PT[style.logoSize]
      const lw = lh * aspect
      const x = logoSlot === 'left' ? M : (w - lw) / 2
      doc.addImage(logo.dataUrl, logo.format, x, h - 10 - lh, lw, lh, undefined, 'FAST')
    }
    if (!isCover && logoSlot !== 'left') {
      doc.setFont(F, 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(...MUTED)
      doc.text(pdfText(data.teamName), M, h - 22)
    }
  }

  /** Page 1: logo, title, date, venue and the guest schedule (the Live Day items guests see). A long schedule continues on a second page. */
  function drawCover() {
    const w = P_W
    const cx = w / 2
    let y = 138
    const coverLogo = opts.logo
    if (coverLogo) {
      const aspect = Math.min(coverLogo.widthPx / coverLogo.heightPx, LOGO_MAX_ASPECT)
      const lh = 50
      const lw = Math.min(lh * aspect, 240)
      doc.addImage(coverLogo.dataUrl, coverLogo.format, cx - lw / 2, y - lh, lw, lh, undefined, 'FAST')
    } else {
      label(data.teamName, cx, y - 6, { size: 8, align: 'center', space: 2.4 })
    }
    y += 92

    // Title, up to three lines, in a light weight.
    const titleSize = Math.min(46, Math.max(30, T(15) * 2.4))
    doc.setFont(F, 'normal')
    doc.setFontSize(titleSize)
    doc.setTextColor(...INK)
    const titleLines = (doc.splitTextToSize(pdfText(data.projectTitle), w - 2 * M - 40) as string[]).slice(0, 3)
    for (const line of titleLines) {
      doc.text(line, cx, y, { align: 'center' })
      y += titleSize * 1.15
    }
    doc.setFillColor(...accent)
    doc.rect(cx - 16, y - titleSize * 0.35, 32, 1.5, 'F')
    y += titleSize * 0.55

    doc.setFont(F, 'normal')
    doc.setFontSize(12)
    doc.setTextColor(...INK)
    doc.text(formatDateLong(data.eventDate, locale, t), cx, y, { align: 'center' })
    y += 18
    label(data.venueName, cx, y, { size: 7.5, align: 'center', space: 1.8 })
    y += 20

    if (data.schedule.length > 0) {
      y = Math.max(y + 50, 400)
      const x0 = cx - 165
      const x1 = cx + 165
      const rowH = LH(19)
      const multi = data.schedule.length > 1
      const header = (yy: number) => {
        label(t('guestSchedule'), x0, yy, { space: 1.6 })
        doc.setDrawColor(...RULE)
        doc.setLineWidth(0.5)
        doc.line(x0, yy + 9, x1, yy + 9)
        return yy + 9 + rowH
      }
      y = header(y)
      let limit = P_H - 84
      let first = true
      for (const day of data.schedule) {
        const need = (multi ? rowH : 0) + rowH
        if (y + need > limit) {
          newPage('p')
          if (first) beginSection(t('guestSchedule'))
          first = false
          y = pageTitle('', t('guestSchedule')) + 6
          limit = P_H - FOOT
        }
        if (multi) {
          label(day.date ? formatDateLong(day.date, locale, t) : pdfText(day.label), x0, y - 4, { color: accent, size: B(6.5) })
          y += rowH * 0.8
        }
        for (const it of day.items) {
          if (y + rowH > limit) {
            newPage('p')
            if (first) beginSection(t('guestSchedule'))
            first = false
            y = pageTitle('', t('guestSchedule')) + 6
            limit = P_H - FOOT
          }
          doc.setFont(F, 'bold')
          doc.setFontSize(B(9))
          doc.setTextColor(...accent)
          doc.text(`${clockLabel(it.startMin)} – ${clockLabel(it.endMin)}`, x0, y)
          doc.setFont(F, 'normal')
          doc.setFontSize(B(10))
          doc.setTextColor(...INK)
          doc.text(fit(pdfText(it.title), x1 - x0 - 92), x0 + 92, y)
          doc.setDrawColor(238, 235, 232)
          doc.line(x0, y + rowH * 0.38, x1, y + rowH * 0.38)
          y += rowH
        }
      }
    }

    label(t('preparedBy', { team: data.teamName }), cx, P_H - 62, { size: 6.5, align: 'center', space: 1.2, color: FAINT })
  }

  return doc
}
