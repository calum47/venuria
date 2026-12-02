import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { zoneAreaM2 } from '@/lib/zones'
import { INTL_TAG } from '@/i18n/config'
import { chairsClockwise, drawPlan, drawTableCloseup, tableHeading, tablesOfRoom } from './plan'
import { formatDateLong, pdfText } from './text'
import type { PdfExportData, PdfGuest, PdfOptions } from './types'
import { BRAND_HEIGHT_PT, DEFAULT_PDF_STYLE, LOGO_HEIGHT_PT, LOGO_MAX_ASPECT, SPACING_FACTOR, fontOption, hexToRgb } from './style'

const M = 36 // page margin, pt
const TOP = 52 // first content line under the running header

type Doc = jsPDF & { lastAutoTable?: { finalY: number } }

function hexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [99, 102, 241]
}

/** Builds the PDF in memory. Works in the browser and in Node (used by the tests). */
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
  const k = style.baseSize / 9 // body text scale (the original layout was drawn at 9 pt)
  const sp = SPACING_FACTOR[style.spacing]
  const T = (n: number) => (style.titleSize * n) / 15 // heading sizes keep their ratio to the 15 pt title
  const B = (n: number) => Math.round(n * k * 2) / 2
  const lineSp = style.spacing === 'compact' ? 0.95 : style.spacing === 'roomy' ? 1.3 : 1 // gentler than cell padding: lines must never touch
  const LH = (n: number) => n * k * lineSp // line pitch / gap
  const W = (n: number) => n * k // fixed column widths grow with the text
  const PAD = (n: number) => n * sp
  const SUB = Math.max(0, k - 1) * 20 // a bigger body text can wrap the subtitle onto a second line
  const TG = Math.max(0, style.titleSize - 15) // extra room under a title bigger than the default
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

  // Sections in order with the page they start on: for the contents list on the cover and the running header.
  const starts: { label: string; page: number }[] = []
  const beginSection = (label: string) => starts.push({ label, page: doc.getNumberOfPages() })
  const sectionOfPage = (page: number) => {
    let label = ''
    for (const st of starts) if (st.page <= page) label = st.label
    return label
  }

  /** The accent mixed with white: header row fill, stat boxes. */
  const tint = (f: number): [number, number, number] => [0, 1, 2].map((i) => Math.round(255 - (255 - accent[i]) * f)) as [number, number, number]
  const INK: [number, number, number] = [28, 28, 30]
  const MUTED: [number, number, number] = [110, 110, 115]
  const RULE: [number, number, number] = [225, 223, 220]
  const AMBER: [number, number, number] = [166, 95, 0]

  /** Shared look of every table: light accent header, zebra rows, hairlines between rows. */
  const tableLook = (fontSize: number, padding: number) => ({
    theme: 'plain' as const,
    styles: { font: F, fontSize, cellPadding: padding, textColor: INK, lineColor: RULE, lineWidth: { bottom: 0.4 } },
    headStyles: { font: F, fontStyle: 'bold' as const, textColor: accent, fillColor: tint(0.12), lineColor: accent, lineWidth: { bottom: 0.8 } },
    alternateRowStyles: { fillColor: [249, 248, 246] as [number, number, number] },
  })

  /** A row of small boxes with a big figure and its label (cover, guest list). Returns the height used. */
  const statRow = (items: { label: string; value: string }[], x: number, y: number, width: number) => {
    const gap = 8
    const bw = (width - gap * (items.length - 1)) / items.length
    const bh = 40 * Math.max(1, k * 0.9)
    items.forEach((it, i) => {
      const bx = x + i * (bw + gap)
      doc.setFillColor(...tint(0.07))
      doc.roundedRect(bx, y, bw, bh, 4, 4, 'F')
      doc.setFont(F, 'bold')
      doc.setFontSize(B(15))
      doc.setTextColor(...accent)
      doc.text(it.value, bx + 9, y + bh * 0.5)
      doc.setFont(F, 'normal')
      doc.setFontSize(B(7.5))
      doc.setTextColor(...MUTED)
      doc.text((doc.splitTextToSize(it.label, bw - 14)[0] as string) ?? '', bx + 9, y + bh - 8)
    })
    return bh
  }

  // ── 0. Cover: title, date, venue, figures; the contents list is filled in at the end, once page numbers are known ──
  const withCover = opts.sections.cover !== false
  if (withCover) {
    newPage('p')
    beginSection('')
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
      doc.setFont(F, 'bold')
      doc.setFontSize(T(15))
      doc.setTextColor(...accent)
      doc.text(pdfText(room.name), M, TOP + 8)

      const sideX = 640
      const sideW = 842 - M - sideX
      drawPlan(doc, room, objs, catalog, zones, { x: M, y: TOP + 22 + TG, w: sideX - M - 16, h: 595 - TOP - 22 - 50 - TG }, F)

      const tables = tablesOfRoom(room.id, data.objects, catalog)
      const chairs = objs.filter((o) => o.isChairFor || catalog[o.catalogItemId]?.category === 'chairs').length
      const seatedHere = data.assignments.filter((a) => objectById.get(a.layoutObjectId)?.roomId === room.id).length
      // Side panel: a soft card behind the figures, legend and notes.
      const panelTop = TOP + 18 + TG
      doc.setFillColor(248, 247, 245)
      doc.roundedRect(sideX - 10, panelTop, sideW + 20, 595 - 46 - panelTop, 6, 6, 'F')
      let y = panelTop + 12
      y += statRow(
        [
          { label: t('statTables'), value: String(tables.length) },
          { label: t('statChairs'), value: String(chairs) },
          { label: t('statSeated'), value: String(seatedHere) },
        ],
        sideX,
        y,
        sideW,
      ) + LH(18)

      if (zones.length > 0) {
        doc.setFont(F, 'bold')
        doc.setFontSize(B(7.5))
        doc.setTextColor(...MUTED)
        doc.text(t('zones').toUpperCase(), sideX, y)
        y += LH(12)
        doc.setFont(F, 'normal')
        for (const z of zones) {
          const [r, g, b] = hexRgb(z.color)
          doc.setFillColor(r, g, b)
          doc.roundedRect(sideX, y - 7, 9, 9, 2, 2, 'F')
          doc.setTextColor(20, 20, 20)
          const area = t('sqm', { area: zoneAreaM2(z).toFixed(1) })
          doc.text(doc.splitTextToSize(pdfText(z.name), sideW - 60)[0] ?? '', sideX + 14, y)
          doc.setTextColor(110, 110, 110)
          doc.text(area, sideX + sideW, y, { align: 'right' })
          y += LH(13)
        }
        y += LH(8)
      }

      const notes = tables
        .map((tb, i) => ({ h: tableHeading(tb, i, t), note: tb.tableNote?.trim() ?? '' }))
        .filter((n) => n.note)
      if (notes.length > 0) {
        doc.setFont(F, 'bold')
        doc.setFontSize(B(7.5))
        doc.setTextColor(...MUTED)
        doc.text(t('tableNotes').toUpperCase(), sideX, y)
        y += LH(12)
        let continued = false
        let cx = sideX
        let cw = sideW
        let limit = 595 - 40
        for (const n of notes) {
          const lines = doc.splitTextToSize(`${n.h}: ${pdfText(n.note)}`, cw) as string[]
          if (y + lines.length * LH(11) > limit) {
            if (!continued) {
              continued = true
              newPage('l')
              doc.setFont(F, 'bold')
              doc.setFontSize(T(12))
              doc.setTextColor(...accent)
              doc.text(t('tableNotesContinued', { room: pdfText(room.name) }), M, TOP + 8)
              cx = M
              cw = 842 - 2 * M
              limit = 595 - 40
            } else {
              newPage('l')
            }
            y = TOP + 28 + TG
          }
          doc.setFont(F, 'normal')
          doc.setFontSize(B(8.5))
          doc.setTextColor(50, 50, 50)
          doc.text(lines, cx, y)
          y += lines.length * LH(11) + 3
        }
      }
    }
  }

  // ── 1b. Table close-ups: each table zoomed in, chairs numbered, with who sits where ─────
  if (opts.sections.tableViews) {
    const guestAtSeat = new Map<string, PdfGuest>()
    for (const a of data.assignments) {
      const g = guestById.get(a.guestId)
      if (g) guestAtSeat.set(a.layoutObjectId, g)
    }
    const COLS = 2
    const ROWS = 2
    const gx = 16
    const gy = 14
    const top = TOP + 24 + TG
    const cardW = (842 - 2 * M - gx * (COLS - 1)) / COLS
    const cardH = (595 - 50 - top - gy * (ROWS - 1)) / ROWS
    let any = false
    for (const room of rooms) {
      const tables = tablesOfRoom(room.id, data.objects, catalog)
      if (tables.length === 0) continue
      const perPage = COLS * ROWS
      for (let start = 0; start < tables.length; start += perPage) {
        newPage('l')
        if (!any) beginSection(t('tocTableViews'))
        any = true
        doc.setFont(F, 'bold')
        doc.setFontSize(T(15))
        doc.setTextColor(...accent)
        doc.text(pdfText(start === 0 ? t('tableViewsTitle', { room: room.name }) : t('tableViewsContinued', { room: room.name })), M, TOP + 8)
        tables.slice(start, start + perPage).forEach((tb, j) => {
          const idx = start + j
          const cx = M + (j % COLS) * (cardW + gx)
          const cy = top + Math.floor(j / COLS) * (cardH + gy)
          doc.setDrawColor(200, 200, 200)
          doc.setLineWidth(0.5)
          doc.roundedRect(cx, cy, cardW, cardH, 4, 4, 'S')
          const heading = tableHeading(tb, idx, t)
          doc.setFont(F, 'bold')
          doc.setFontSize(T(11))
          doc.setTextColor(...accent)
          doc.text(pdfText(heading), cx + 10, cy + 16)

          const chairs = chairsClockwise(tb, data.objects)
          const filled = chairs.map((c) => guestAtSeat.has(c.id))
          const drawW = cardW * 0.42
          drawTableCloseup(doc, tb, chairs, filled, catalog, { x: cx + 10, y: cy + 26, w: drawW - 10, h: cardH - 36 }, pdfText(heading), accent, F)

          const lx = cx + drawW + 14
          const lw = cardW - drawW - 24
          const extra = [...guestAtSeat.entries()].filter(([seat]) => seat === tb.id).map(([, g]) => g)
          const lines = chairs.length + extra.length + (extra.length > 0 ? 1 : 0)
          const avail = cardH - 36
          const pitch = Math.min(LH(15), avail / Math.max(1, lines))
          const fs = Math.max(6, Math.min(B(9), pitch * 0.72))
          let ly = cy + 32
          doc.setFontSize(fs)
          chairs.forEach((c, i) => {
            const g = guestAtSeat.get(c.id)
            doc.setFont(F, 'bold')
            doc.setTextColor(90, 90, 90)
            doc.text(`${i + 1}`, lx + 12, ly, { align: 'right' })
            doc.setFont(F, 'normal')
            if (g) {
              doc.setTextColor(20, 20, 20)
              doc.text((doc.splitTextToSize(pdfText(g.name), lw - 20)[0] as string) ?? '', lx + 18, ly)
            } else {
              doc.setTextColor(160, 160, 160)
              doc.text(t('chairFree'), lx + 18, ly)
            }
            ly += pitch
          })
          if (extra.length > 0) {
            doc.setFont(F, 'bold')
            doc.setTextColor(90, 90, 90)
            doc.text(t('atTableNoChair'), lx, ly)
            ly += pitch
            doc.setFont(F, 'normal')
            doc.setTextColor(20, 20, 20)
            for (const g of extra) {
              doc.text((doc.splitTextToSize(pdfText(g.name), lw - 10)[0] as string) ?? '', lx + 8, ly)
              ly += pitch
            }
          }
        })
      }
    }
    if (!any) {
      newPage('l')
      beginSection(t('tocTableViews'))
      doc.setFont(F, 'normal')
      doc.setFontSize(B(10))
      doc.setTextColor(60, 60, 60)
      doc.text(t('tableViewsEmpty'), M, TOP + 32 + TG)
    }
  }

  // ── 2. Itemised list ───────────────────────────────────────────────────────
  if (opts.sections.items) {
    newPage('p')
    beginSection(t('itemsTitle'))
    doc.setFont(F, 'bold')
    doc.setFontSize(T(15))
    doc.setTextColor(...accent)
    doc.text(t('itemsTitle'), M, TOP + 8)
    doc.setFont(F, 'normal')
    doc.setFontSize(B(8.5))
    doc.setTextColor(100, 100, 100)
    doc.text(
      doc.splitTextToSize(
        t('itemsIntro', { venue: pdfText(data.venueName) }),
        595 - 2 * M,
      ),
      M,
      TOP + 22 + TG,
    )
    const rows = data.itemRows
    if (rows.length === 0) {
      doc.setFontSize(B(10))
      doc.text(t('nothingPlaced'), M, TOP + 52 + TG)
    } else {
      autoTable(doc, {
        startY: TOP + 40 + TG + SUB,
        margin: { left: M, right: M, top: TOP, bottom: 40 },
        head: [[t('colItem'), t('colPlaced'), t('colVenueHas'), t('colToRent')]],
        body: rows.map((r) => [
          pdfText(r.name),
          String(r.used),
          r.isStockTracked ? String(r.venueStock) : t('notTracked'),
          r.shortfall > 0
            ? t('shortage', { count: r.shortfall }) +
              (r.rentalAvailability.length > 0
                ? t('availableFrom') + r.rentalAvailability.map((a) => `${pdfText(a.companyName)} (${a.quantity})`).join(', ')
                : t('noRentalStock'))
            : '—',
        ]),
        ...tableLook(B(9), PAD(4)),
        columnStyles: { 1: { halign: 'right', cellWidth: W(48) }, 2: { halign: 'right', cellWidth: W(62) } },
        didParseCell: (h) => {
          if (h.section === 'head' && (h.column.index === 1 || h.column.index === 2)) h.cell.styles.halign = 'right'
          if (h.section === 'body' && rows[h.row.index]?.shortfall > 0) {
            h.cell.styles.fillColor = [255, 246, 228]
            if (h.column.index === 3) {
              h.cell.styles.textColor = AMBER
              h.cell.styles.fontStyle = 'bold'
            }
          }
        },
      })
    }
  }

  // ── 3. VIPs & speeches: a card per person with their photo, full name, tags and notes ──────────
  if (opts.sections.vips) {
    newPage('l')
    beginSection(t('vipsTitle'))
    doc.setFont(F, 'bold')
    doc.setFontSize(T(15))
    doc.setTextColor(...accent)
    doc.text(t('vipsTitle'), M, TOP + 8)
    const rank = (g: PdfGuest) => (g.vip && g.speech ? 0 : g.vip ? 1 : 2)
    const people = data.guests
      .filter((g) => g.vip || g.speech)
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, INTL_TAG[locale]))
    if (people.length === 0) {
      doc.setFont(F, 'normal')
      doc.setFontSize(B(10))
      doc.setTextColor(...MUTED)
      doc.text(t('vipsEmpty'), M, TOP + 32 + TG)
    } else {
      // Landscape, six across; as many rows as the text size allows (three at the default size).
      const COLS = 6
      const gap = 8
      const pageW = 842
      const pageBottom = 595 - 46
      const cardW = (pageW - 2 * M - gap * (COLS - 1)) / COLS
      const photo = 50
      const cardH = 10 + photo + 10 + LH(12) * 2 + 16 + LH(10) * 2 + LH(12) + 4
      const top0 = TOP + 22 + TG
      const rowsPerPage = Math.max(1, Math.floor((pageBottom - top0 + gap) / (cardH + gap)))
      const perPage = COLS * rowsPerPage
      people.forEach((g, i) => {
        if (i > 0 && i % perPage === 0) newPage('l')
        const slot = i % perPage
        const col = slot % COLS
        const top = top0 + Math.floor(slot / COLS) * (cardH + gap)
        const x = M + col * (cardW + gap)
        doc.setDrawColor(...RULE)
        doc.setLineWidth(0.6)
        doc.roundedRect(x, top, cardW, cardH, 5, 5, 'S')

        // Photo, cropped square and clipped round; initials when there is none.
        const px = x + (cardW - photo) / 2
        const py = top + 10
        const pic = opts.guestPhotos?.[g.id]
        if (pic) {
          doc.saveGraphicsState()
          doc.circle(px + photo / 2, py + photo / 2, photo / 2, null)
          doc.clip()
          doc.discardPath()
          doc.addImage(pic.dataUrl, pic.format, px, py, photo, photo, undefined, 'FAST')
          doc.restoreGraphicsState()
        } else {
          doc.setFillColor(...tint(0.12))
          doc.circle(px + photo / 2, py + photo / 2, photo / 2, 'F')
          const initials = g.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('')
          doc.setFont(F, 'bold')
          doc.setFontSize(photo * 0.32)
          doc.setTextColor(...accent)
          doc.text(pdfText(initials), px + photo / 2, py + photo / 2, { align: 'center', baseline: 'middle' })
        }

        // Full name (two lines at most).
        let y = py + photo + 14
        doc.setFont(F, 'bold')
        doc.setFontSize(B(9))
        doc.setTextColor(...INK)
        const nameLines = (doc.splitTextToSize(pdfText(g.name), cardW - 12) as string[]).slice(0, 2)
        for (const line of nameLines) {
          doc.text(line, x + cardW / 2, y, { align: 'center' })
          y += LH(12)
        }

        // Tags.
        const tags = [g.vip ? t('vip') : null, g.speech ? t('speech') : null].filter((x): x is string => !!x)
        doc.setFontSize(B(6.5))
        const tw = tags.map((tag) => doc.getTextWidth(tag) + 10)
        let tx = x + (cardW - (tw.reduce((a, b) => a + b, 0) + 4 * (tags.length - 1))) / 2
        const ty = y - 4
        tags.forEach((tag, j) => {
          const isVip = tag === t('vip') && g.vip && j === 0
          doc.setFillColor(...(isVip ? accent : tint(0.14)))
          doc.roundedRect(tx, ty, tw[j], 10, 5, 5, 'F')
          doc.setTextColor(...(isVip ? ([255, 255, 255] as [number, number, number]) : accent))
          doc.text(tag, tx + tw[j] / 2, ty + 7, { align: 'center' })
          tx += tw[j] + 4
        })
        y = ty + 10 + LH(10)

        // Details: the planner's notes (e.g. "Bride's brother"), then the table.
        doc.setFont(F, 'normal')
        doc.setFontSize(B(7.5))
        doc.setTextColor(70, 70, 72)
        const details = pdfText(g.notes ?? '').trim()
        if (details) {
          const all = doc.splitTextToSize(details, cardW - 12) as string[]
          const lines = all.slice(0, 2)
          // Cut off after two lines: end the second with "..." so it's clear there is more in the guest's notes.
          if (all.length > 2) {
            let last = lines[1]
            while (last.length > 1 && doc.getTextWidth(`${last}...`) > cardW - 12) last = last.slice(0, -1)
            lines[1] = `${last.trimEnd()}...`
          }
          for (const line of lines) {
            doc.text(line, x + cardW / 2, y, { align: 'center' })
            y += LH(10)
          }
        }
        const table = tableNameForGuest(g)
        if (table) {
          doc.setTextColor(...MUTED)
          doc.text(table, x + cardW / 2, top + cardH - 7, { align: 'center' })
        }
      })
    }
  }

  // ── 4. Guest list ──────────────────────────────────────────────────────────
  if (opts.sections.guests) {
    newPage('p')
    beginSection(t('guestListTitle'))
    doc.setFont(F, 'bold')
    doc.setFontSize(T(15))
    doc.setTextColor(...accent)
    doc.text(t('guestListTitle'), M, TOP + 8)
    const g = data.guests
    const count = (f: (x: PdfGuest) => boolean) => g.filter(f).length
    const statsH = statRow(
      [
        { label: t('statGuests'), value: String(g.length) },
        { label: t('vip'), value: String(count((x) => x.vip)) },
        { label: t('statSpeeches'), value: String(count((x) => x.speech)) },
        { label: t('statChildren'), value: String(count((x) => x.ageGroup === 'child' || x.ageGroup === 'teen')) },
        { label: t('statBabies'), value: String(count((x) => x.ageGroup === 'baby')) },
        { label: t('statDietary'), value: String(count((x) => !!x.dietary?.trim())) },
      ],
      M,
      TOP + 18 + TG,
      595 - 2 * M,
    )
    autoTable(doc, {
      startY: TOP + 18 + TG + statsH + 12,
      margin: { left: M, right: M, top: TOP, bottom: 40 },
      head: [[t('colName'), t('colFamily'), t('colGroup'), t('colVip'), t('colDietary'), t('colNotes'), t('colTable')]],
      body: [...g]
        .sort((a, b) => a.name.localeCompare(b.name, INTL_TAG[locale]))
        .map((x) => [
          pdfText(x.name),
          pdfText(x.family),
          AGE_LABEL[x.ageGroup],
          [x.vip ? t('vip') : '', x.speech ? t('speech') : ''].filter(Boolean).join(' + '),
          pdfText(x.dietary),
          pdfText(x.notes),
          tableNameForGuest(x),
        ]),
      ...tableLook(B(8), PAD(3)),
      columnStyles: { 0: { fontStyle: 'bold' }, 3: { cellWidth: W(52) }, 2: { cellWidth: W(38) }, 6: { cellWidth: W(52) } },
      didParseCell: (h) => {
        if (h.section !== 'body') return
        if (h.column.index === 3 && h.cell.raw) {
          h.cell.styles.fontStyle = 'bold'
          h.cell.styles.textColor = accent
        }
        if (h.column.index === 2 && h.cell.raw === AGE_LABEL.adult) h.cell.styles.textColor = MUTED
        if (h.column.index === 4 && h.cell.raw) h.cell.styles.textColor = AMBER
        if ((h.column.index === 1 || h.column.index === 5) && h.cell.raw) h.cell.styles.textColor = MUTED
      },
    })
  }

  // ── Cover contents (page numbers are known now) ──────────────────────────
  if (withCover) {
    doc.setPage(1)
    drawCover()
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
      // Header: wedding · section on the left, the date on the right, a hairline with a short accent bar.
      const left = pdfText(data.projectTitle)
      doc.setFont(F, 'bold')
      doc.setFontSize(8.5)
      doc.setTextColor(...INK)
      doc.text(left, M, 24)
      const section = sectionOfPage(p)
      if (section) {
        const lw = doc.getTextWidth(left)
        doc.setFont(F, 'normal')
        doc.setTextColor(...MUTED)
        doc.text(`  ·  ${pdfText(section)}`, M + lw, 24)
      }
      doc.setFont(F, 'normal')
      doc.setTextColor(...MUTED)
      doc.text(formatDateLong(data.eventDate, locale, t), w - M, 24, { align: 'right' })
      doc.setDrawColor(...RULE)
      doc.setLineWidth(0.5)
      doc.line(M, 32, w - M, 32)
      doc.setFillColor(...accent)
      doc.rect(M, 31, 36, 2, 'F')
    }

    // Footer. The Venuria mark is fixed at the bottom right and cannot be turned off; the page
    // number sits just left of it. The team logo takes the bottom left or centre (their choice);
    // when the left is free, the team name goes there.
    const brandH = BRAND_HEIGHT_PT
    let brandLeft: number
    if (opts.brandMark) {
      const bw = brandH * (opts.brandMark.widthPx / opts.brandMark.heightPx)
      brandLeft = w - M - bw
      doc.addImage(opts.brandMark.dataUrl, opts.brandMark.format, brandLeft, h - 10 - brandH, bw, brandH, undefined, 'FAST')
    } else {
      // Fallback if the image could not be loaded: the name is still printed.
      doc.setFont(F, 'bold')
      doc.setFontSize(11)
      doc.setTextColor(...accent)
      const tw = doc.getTextWidth('Venuria')
      brandLeft = w - M - tw
      doc.text('Venuria', brandLeft, h - 16)
    }
    if (!isCover) {
      doc.setFont(F, 'normal')
      doc.setFontSize(8)
      doc.setTextColor(...MUTED)
      doc.text(t('pageOf', { page: p, total }), brandLeft - 12, h - 20, { align: 'right' })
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
      doc.setFontSize(8)
      doc.setTextColor(...MUTED)
      doc.text(pdfText(data.teamName), M, h - 20)
    }
  }

  /** Page 1: logo, title, date and venue, the main figures, and the contents with page numbers. */
  function drawCover() {
    const w = 595
    const cx = w / 2
    doc.setFillColor(...accent)
    doc.rect(0, 0, w, 6, 'F')
    let y = 170
    const coverLogo = opts.logo
    if (coverLogo) {
      const aspect = Math.min(coverLogo.widthPx / coverLogo.heightPx, LOGO_MAX_ASPECT)
      const lh = 52
      const lw = Math.min(lh * aspect, 260)
      doc.addImage(coverLogo.dataUrl, coverLogo.format, cx - lw / 2, y - lh, lw, lh, undefined, 'FAST')
      y += 40
    } else {
      doc.setFont(F, 'normal')
      doc.setFontSize(9)
      doc.setTextColor(...MUTED)
      doc.text(pdfText(data.teamName).toUpperCase(), cx, y, { align: 'center', charSpace: 1.5 })
      y += 40
    }

    // Title, up to three lines.
    const titleSize = Math.max(26, T(15) * 2.2)
    doc.setFont(F, 'bold')
    doc.setFontSize(titleSize)
    doc.setTextColor(...INK)
    const titleLines = (doc.splitTextToSize(pdfText(data.projectTitle), w - 2 * M - 40) as string[]).slice(0, 3)
    y += 60
    for (const line of titleLines) {
      doc.text(line, cx, y, { align: 'center' })
      y += titleSize * 1.15
    }
    doc.setFillColor(...accent)
    doc.rect(cx - 24, y - titleSize * 0.4, 48, 2, 'F')
    y += 18

    doc.setFont(F, 'normal')
    doc.setFontSize(13)
    doc.setTextColor(...INK)
    doc.text(formatDateLong(data.eventDate, locale, t), cx, y, { align: 'center' })
    y += 18
    doc.setFontSize(10.5)
    doc.setTextColor(...MUTED)
    doc.text(pdfText(data.venueName), cx, y, { align: 'center' })
    y += 40

    // Figures.
    const seated = new Set(data.assignments.map((a) => a.guestId)).size
    const tableCount = rooms.reduce((n, r) => n + tablesOfRoom(r.id, data.objects, catalog).length, 0)
    const figW = 360
    statRow(
      [
        { label: t('statGuests'), value: String(data.guests.length) },
        { label: t('statSeated'), value: String(seated) },
        { label: t('statTables'), value: String(tableCount) },
        { label: t('statRooms'), value: String(rooms.length) },
      ],
      cx - figW / 2,
      y,
      figW,
    )
    y += 90

    // Contents.
    const items = starts.filter((st) => st.label)
    if (items.length > 0) {
      const x0 = cx - 160
      const x1 = cx + 160
      doc.setFont(F, 'bold')
      doc.setFontSize(8)
      doc.setTextColor(...MUTED)
      doc.text(t('contents').toUpperCase(), x0, y, { charSpace: 1.2 })
      y += 8
      doc.setDrawColor(...RULE)
      doc.setLineWidth(0.5)
      doc.line(x0, y, x1, y)
      y += 18
      for (const st of items) {
        doc.setFont(F, 'normal')
        doc.setFontSize(11)
        doc.setTextColor(...INK)
        doc.text(pdfText(st.label), x0, y)
        doc.setFont(F, 'bold')
        doc.setTextColor(...accent)
        doc.text(String(st.page), x1, y, { align: 'right' })
        // Dotted leader between the name and the page number.
        const from = x0 + doc.getTextWidth(pdfText(st.label)) + 8
        doc.setFont(F, 'normal')
        const to = x1 - doc.getTextWidth(String(st.page)) - 8
        if (to > from) {
          doc.setDrawColor(200, 198, 195)
          doc.setLineDashPattern([0.5, 2.5], 0)
          doc.line(from, y - 1, to, y - 1)
          doc.setLineDashPattern([], 0)
        }
        y += 22
      }
    }

    doc.setFont(F, 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.text(t('preparedBy', { team: pdfText(data.teamName) }), cx, 842 - 56, { align: 'center' })
  }

  return doc
}
