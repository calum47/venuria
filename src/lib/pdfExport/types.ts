import type { LayoutObject, ObstacleShape, Point2D, ProjectZone } from '@/types'
import type { PdfStyle } from './style'
import type { Locale } from '@/i18n/config'
import type { Tr } from '@/i18n/types'

export type PdfRoom = {
  id: string
  name: string
  /** Traced boundary in cm; empty → fall back to the bounding box. */
  polygon: Point2D[]
  widthCm: number
  depthCm: number
  obstacles: ObstacleShape[]
}

export type PdfCatalogItem = { name: string; category: string; widthCm: number; depthCm: number; scope?: 'per_seat' | 'per_table' | null }

export type PdfObject = LayoutObject & { roomId: string }

export type PdfItemRow = {
  name: string
  category: string
  used: number
  venueStock: number
  isStockTracked: boolean
  shortfall: number
  rentalAvailability: { companyName: string; quantity: number }[]
}

export type PdfGuest = {
  id: string
  name: string
  vip: boolean
  speech: boolean
  ageGroup: 'adult' | 'teen' | 'child' | 'baby'
  dietary: string | null
  /** Short diet labels: the planner's correction, else what the AI read ("Vegetarian, Nut allergy"). Null when the diets were never read. */
  dietShort: string | null
  notes: string | null
  family: string | null
  /** Planner marked this guest as not needing a seat. */
  seatDismissed: boolean
  /** Path in the private guest-photos bucket, if the guest has a photo. */
  photoPath: string | null
}

/** One item of the guest schedule (the "Live Day" items guests see on the RSVP link). */
export type PdfScheduleItem = { dayId: string; title: string; startMin: number; endMin: number }
export type PdfScheduleDay = { id: string; label: string; date: string | null; items: PdfScheduleItem[] }

export type PdfExportData = {
  venueName: string
  /** Couple's names, or the venue name when the project has none: the heading of the PDF. */
  projectTitle: string
  teamName: string
  /** ISO yyyy-mm-dd or null */
  eventDate: string | null
  rooms: PdfRoom[]
  objects: PdfObject[]
  catalog: Record<string, PdfCatalogItem>
  zones: ProjectZone[]
  itemRows: PdfItemRow[]
  guests: PdfGuest[]
  /** Days that have at least one item guests see, in order. Empty = no schedule on the cover. */
  schedule: PdfScheduleDay[]
  /** guestId → layout object id (the chair) */
  assignments: { guestId: string; layoutObjectId: string }[]
  /** The team's saved look (validated; defaults when the team never set one). */
  teamStyle: PdfStyle
  /** Path of the team logo in the private team-logos bucket, if one is uploaded. */
  logoPath: string | null
}

export type PdfSections = {
  /** First page: title, date, venue, figures and contents. Left out = on. */
  cover?: boolean
  plans: boolean
  /** One card per table: its chairs numbered, with who sits where. */
  tableViews: boolean
  items: boolean
  /** A page of VIPs and people giving a speech: photo, full name, tags, notes. */
  vips: boolean
  guests: boolean
}

/** The team logo, ready to draw: an image data URL plus its pixel size (for the aspect ratio). */
export type PdfLogo = { dataUrl: string; format: 'PNG' | 'JPEG'; widthPx: number; heightPx: number }

/** Base64 of the regular and bold TTF files of the chosen font. */
export type PdfFontData = { normal: string; bold: string }

export type PdfOptions = {
  /** Translator for the "Pdf" namespace and the language of the document (dates). */
  t: Tr
  locale: Locale
  sections: PdfSections
  /** Rooms to include in the plans and table close-ups. */
  roomIds: string[]
  /** The team's look. Omitted → the built-in default (same as before this setting existed). */
  style?: PdfStyle
  /** Required for any font other than Helvetica; without it the PDF falls back to Helvetica. */
  fonts?: PdfFontData | null
  /** The team's logo; drawn on every page when the style has showLogo on. */
  logo?: PdfLogo | null
  /** The Venuria mark: always drawn, whatever the style says. If it could not be loaded a text fallback is printed. */
  brandMark?: PdfLogo | null
  /** Guest id → square photo, for the VIPs & speeches page. Missing → initials. */
  guestPhotos?: Record<string, PdfLogo> | null
}
