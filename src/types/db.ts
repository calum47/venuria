// ─── Raw DB row shapes ─────────────────────────────────────────────────────────
// snake_case rows as returned by Supabase, mirroring the SQL schema (unlike the camelCase domain types in index.ts).
// The editor page maps them to LayoutObject / Room / etc. before they reach the stores.

export type DbCatalogItem = {
  id: string
  name: string
  category: string
  owner_type: 'venue' | 'rental'
  venue_id: string | null
  rental_company_id: string | null
  width_cm: number
  depth_cm: number
  height_cm: number
  price_per_unit: number | null
  image_url: string | null
  model_url: string | null
  /** Migration 033: how a table-setting quantity multiplies (per seat or per table). null = not a table-setting item. */
  scope: 'per_seat' | 'per_table' | null
}

/** Migration 033: a team-wide, named table setting. */
export type DbTableSettingTemplate = {
  id: string
  team_id: string
  name: string
  created_at: string
  table_setting_template_items: DbTableSettingTemplateItem[]
}

export type DbTableSettingTemplateItem = {
  id: string
  template_id: string
  catalog_item_id: string
  quantity: number
}

export type DbRoom = {
  id: string
  venue_id: string
  name: string
  type: 'indoor' | 'outdoor'
  bounding_box_width_cm: number
  bounding_box_depth_cm: number
  // floor_polygon already existed in the DB (jsonb, default '[]') but was never
  // part of this type or read anywhere — dead field. Now the traced boundary.
  floor_polygon: { x: number; y: number }[]
  obstacles: import('./index').ObstacleShape[]
  /** People limit when the room is set up seated / standing, set by the Venue Manager (migration 024). null = not set. */
  capacity_seated: number | null
  capacity_standing: number | null
  floor_plan_image_url: string | null
  floor_plan_image_width_px: number | null
  floor_plan_image_height_px: number | null
  cm_per_px: number | null
  /** A photo of the area, shown in the Plan Editor's area picker (migration 095). null = none; the floor plan stands in. */
  photo_url: string | null
}

export type DbLayoutObject = {
  id: string
  project_id: string
  room_id: string
  catalog_item_id: string
  position_x_cm: number
  position_y_cm: number
  rotation_deg: number
  quantity: number
  extra_data: Record<string, unknown> | null
}

export type DbAgeGroup = 'adult' | 'teen' | 'child' | 'baby'

export type DbGuest = {
  id: string
  project_id: string
  name: string
  notes: string | null
  created_at: string
  // Migration 016
  is_vip: boolean
  gives_speech: boolean
  dietary: string | null
  age_group: DbAgeGroup
  /** Migration 090: at most two guests per project are marked Bride or Groom. */
  couple_role: 'bride' | 'groom' | null
  family_id: string | null
  /** Path in the private `guest-photos` bucket: {team_id}/{project_id}/{uuid}.jpg */
  photo_path: string | null
  // Migration 018: planner says this guest will not sit (flag dismissed, with a reason)
  seat_dismissed_note: string | null
  seat_dismissed_at: string | null
  seat_dismissed_by: string | null
  // Migration 025: RSVP over a shared link. rsvp_status null = pending.
  rsvp_status: 'attending' | 'declined' | 'maybe' | null
  rsvp_at: string | null
  rsvp_source: 'link' | 'planner' | null
  rsvp_consent_at: string | null
  /** Added through the link (not on the list) or a plus-one: the planner has not looked at it yet. */
  rsvp_needs_review: boolean
  // Migration 069
  /** 'rejected': the couple said no to this person; link answers are kept but change nothing. */
  invitation_status: 'invited' | 'rejected'
  /** Why the row is flagged "To review" (empty = nothing to review). */
  rsvp_review: RsvpReviewReason[]
  // Migration 077: diet counter. Labels joined with "; ".
  diet_ai?: string | null
  diet_ai_source?: string | null
  diet_planner?: string | null
  diet_planner_source?: string | null
}

export type RsvpReviewReason =
  | { reason: 'no_match'; on?: string }
  | { reason: 'attendance_changed'; on: string; from: 'attending' | 'declined' | 'maybe'; to: 'attending' | 'declined' | 'maybe' }
  | { reason: 'dietary_removed'; on: string }
  | { reason: 'planner_edit_replaced'; on: string }
  /** Migration 107: a Yes / No for an extra event changed. `event` is the event's name at that moment. */
  | { reason: 'event_changed'; on: string; event: string; to: boolean }

/** Migration 069: partner (symmetric, guest_a < guest_b), parent (a = parent, b = child), companion (a added b). */
export type DbGuestLink = {
  id: string
  project_id: string
  guest_a: string
  guest_b: string
  relation: 'partner' | 'parent' | 'companion'
  created_at: string
}

/** Migration 069: every answer ever given for a guest. */
export type DbGuestRsvpVersion = {
  id: number
  project_id: string
  guest_id: string
  source: 'link' | 'planner'
  /** The guest who typed it when it was not the guest themselves. */
  entered_by_guest_id: string | null
  rsvp_status: 'attending' | 'declined' | 'maybe' | null
  dietary: string | null
  age_group: DbAgeGroup | null
  /** Migration 107: the Yes / No for each extra event in this submission (event id → attending). */
  day_answers?: Record<string, boolean> | null
  created_at: string
}

/** One row per project (migration 025): the shared RSVP link and its settings. */
export type DbProjectRsvp = {
  project_id: string
  token: string
  enabled: boolean
  deadline: string | null
  welcome_message: string | null
  /** Guests may add people who are not on the list (flagged "To review"). */
  allow_plus_one: boolean
  // Migration 069
  /** Guests may answer for people who are on the list, in the same submission. */
  allow_answer_for_others: boolean
  /** Age bands guests are asked for when adding a child: any of baby, child, teen. Empty = not asked. */
  age_bands: ('baby' | 'child' | 'teen')[]
  /** The planner's free-text companion policy, shown on the page (not enforced). */
  companion_note: string | null
  created_at: string
  updated_at: string
  // Migration 026: page content
  /** Path in the private `rsvp-media` bucket. */
  cover_path: string | null
  // Migration 065: how the cover is framed (see lib/coverFrame.ts)
  cover_zoom: number
  cover_x: number
  cover_y: number
  cover_rotation: number
  // Migration 066: optional separate framing for phones (all null = same as computer)
  cover_m_zoom: number | null
  cover_m_x: number | null
  cover_m_y: number | null
  cover_m_rotation: number | null
  /** One line per row, e.g. "17:00 Ceremony". */
  schedule: string | null
  dress_code: string | null
  map_url: string | null
  area_text: string | null
  show_details: boolean
  show_area: boolean
  show_hotels: boolean
  // Migration 030
  default_lang: 'es' | 'en' | 'fr'
  section_order: string[]
  // Migration 054: optional map (off by default)
  show_map: boolean
  map_address: string | null
  map_lat: number | null
  map_lng: number | null
  // Migration 055: translations of the text above (see rsvpTranslations.ts)
  translations: unknown
  // Migration 056: the wedding-day schedule has its own switch
  show_schedule: boolean
  // Migration 057: the title of the wedding-day block (null = the page's default title)
  schedule_title: string | null
  // Migration 071: the link on the event days
  /** 'off' | 'wedding' (event date only) | 'all' (every dated timetable day). */
  day_of_mode: 'off' | 'wedding' | 'all'
  /** "HH:MM:SS" on the wedding day from which guests can look up their seat; null = no seat finder. */
  seat_finder_from: string | null
}

/** Migration 107: an event guests answer the RSVP for. The main one's answer is guests.rsvp_status. */
export type DbRsvpDay = {
  id: string
  project_id: string
  position: number
  name: string
  /** yyyy-mm-dd */
  event_date: string | null
  is_main: boolean
  translations: unknown
  created_at: string
}

/** Migration 107: one guest's Yes / No for one extra event. */
export type DbGuestDayAnswer = {
  guest_id: string
  day_id: string
  project_id: string
  attending: boolean
  source: 'link' | 'planner'
  answered_at: string
}

/** Migration 108: this guest is NOT invited to this extra event (no row = invited). */
export type DbGuestDayExclusion = {
  guest_id: string
  day_id: string
  project_id: string
  created_at: string
}

/** One day-by-day entry (migration 056). */
export type DbRsvpEvent = {
  id: string
  project_id: string
  position: number
  /** yyyy-mm-dd */
  event_date: string | null
  /** HH:MM */
  starts_at: string | null
  ends_at: string | null
  title: string
  location: string | null
  description: string | null
  /** Short label, e.g. the dress code of that event. */
  tag: string | null
  translations: unknown
  created_at: string
}

export type DbRsvpPhoto = {
  /** Migration 055 */
  translations: unknown
  id: string
  project_id: string
  path: string
  caption: string | null
  position: number
  created_at: string
}

export type DbRsvpHotel = {
  id: string
  project_id: string
  name: string
  address: string | null
  url: string | null
  booking_note: string | null
  description: string | null
  image_path: string | null
  position: number
  created_at: string
  // Migration 054
  maps_url: string | null
  lat: number | null
  lng: number | null
  translations: unknown
}

export type DbGuestFamily = {
  id: string
  project_id: string
  name: string
  created_at: string
}

/** One night of one guest's stay. `night` = the evening of that date. */
/** Migration 088: a vendor's staff member, counted for the caterer. */
export type DbStaff = {
  id: string
  project_id: string
  vendor_id: string | null
  name: string
  notes: string | null
  dietary: string | null
  diet_ai: string | null
  diet_ai_source: string | null
  diet_planner: string | null
  diet_planner_source: string | null
  created_at: string
}

/** Migration 089: a hotel suggestion the planner denied (first and last night). */
export type DbGuestStayDismissal = {
  id: string
  project_id: string
  guest_id: string
  hotel: string
  from_night: string
  to_night: string
  created_at: string
}

export type DbGuestStay = {
  id: string
  project_id: string
  guest_id: string
  night: string
  hotel: string
  created_at: string
}

export type DbSeatAssignment = {
  id: string
  project_id: string
  guest_id: string
  layout_object_id: string
}
export type DbProjectActivity = {
  id: string
  project_id: string
  room_id: string | null
  actor_user_id: string | null
  actor_name: string | null
  entity: 'layout_object' | 'guest' | 'seat_assignment' | 'payment' | 'document' | 'timetable' | 'capacity'
  action:
    | 'added' | 'moved' | 'updated' | 'removed' | 'assigned' | 'unassigned' | 'reassigned'
    | 'marked_paid' | 'marked_unpaid' | 'new_version' | 'override' | 'shifted' | 'unshifted'
  entity_id: string | null
  summary: {
    name?: string | null
    label?: string | null
    guest_name?: string | null
    vendor?: string | null // payment events
    kind?: string | null // document events
    version?: number | null // document events
    title?: string | null // timetable events
  }
  created_at: string
}

/** project_payments (migration 015). `paid_at` null = unpaid; overdue is derived, never stored. */
export type DbProjectPayment = {
  id: string
  project_id: string
  vendor_name: string
  /** Link to the team vendor list (migration 023); null = free text, not in the list. */
  vendor_id: string | null
  label: string
  amount: number // numeric(12,2)
  due_date: string // YYYY-MM-DD
  paid_at: string | null // YYYY-MM-DD
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  // Migration 078: shown in the couple's area; when the couple last uploaded proof of payment.
  visible_to_couple?: boolean
  couple_proof_at?: string | null
}

/** Migration 084: one saved choice for the payment "For" dropdown, personal to the signed-in user. */
export type DbUserPaymentLabel = {
  id: string
  user_id: string
  label: string
  created_at: string
}

export type DbDocumentKind =
  | 'contract_draft' | 'signed_contract' | 'quote' | 'invoice' | 'insurance_permit' | 'receipt' | 'other'

/** project_documents. The file lives in the private `project-documents` bucket. A document is a group of rows sharing `version_group_id`; the highest `version` is current. */
export type DbProjectDocument = {
  id: string
  project_id: string
  payment_id: string | null
  vendor_name: string | null
  kind: DbDocumentKind
  label: string
  storage_path: string // {team_id}/{project_id}/{uuid}.pdf
  size_bytes: number
  uploaded_by: string | null
  created_at: string
  version_group_id: string
  version: number
  // Vendor exchange (migration 061)
  thread_id: string | null
  rental_company_id: string | null
  shared_with_vendor: boolean
  uploaded_by_vendor: boolean
  // Migration 078
  visible_to_couple?: boolean
  uploaded_by_couple?: boolean
  status: 'pending' | 'accepted' | 'changes_requested' | null
  decided_by: string | null
  decided_at: string | null
  decision_note: string | null
}

export type DbVendorThread = {
  id: string
  project_id: string
  rental_company_id: string
  title: string
  quantity: number | null
}

export type DbThreadNote = {
  id: string
  thread_id: string
  side: 'planner' | 'vendor'
  kind: 'note' | 'decision'
  decision: 'accepted' | 'changes_requested' | null
  author_name: string
  body: string
  document_id: string | null
  created_at: string
}

export type DbProjectZone = {
  id: string
  project_id: string
  room_id: string
  name: string
  color: string
  shape: Record<string, unknown>
  sort_order: number
  created_at: string
}

// ─── Stock Tracking (Phase 23) ─────────────────────────────────────────────

export type DbStockGroup = {
  id: string
  team_id: string
  name: string
  sort_order: number
  created_at: string
}

export type DbStockItem = {
  id: string
  team_id: string
  group_id: string | null
  name: string
  icon_type: 'emoji' | 'photo'
  icon_value: string | null
  cost_price: number
  sell_price: number
  min_stock_alert: number
  on_demand: boolean
  /** Sold every wedding but comes back afterwards (migration 022). */
  reusable: boolean
  reusable_since: string | null
  notes: string | null
  current_stock: number
  created_at: string
}

export type DbStockPurchase = {
  id: string
  item_id: string
  qty: number
  unit_cost: number
  supplier: string | null
  project_id: string | null
  purchased_at: string
}

export type DbStockSale = {
  id: string
  item_id: string
  qty: number
  unit_price: number
  unit_cost_snapshot: number
  project_id: string | null
  sold_at: string
  /** Reusable items: how many came back (0 until confirmed). Migration 022. */
  returned_qty: number
  return_confirmed_at: string | null
}

export type DbStockOrder = {
  id: string
  team_id: string
  item_id: string | null
  project_id: string | null
  qty: number
  status: 'pending' | 'received'
  ordered_at: string
}

/** Migration 100: items set aside for a project or an outside client between two dates. */
export type DbStockReservation = {
  id: string
  team_id: string
  project_id: string | null
  client_name: string | null
  start_date: string
  end_date: string
  notes: string | null
  status: 'reserved' | 'used' | 'cancelled'
  used_at: string | null
  created_by: string | null
  created_at: string
}

/** One line of a reservation: a Team stock product or a furniture catalogue item. */
export type DbStockReservationLine = {
  id: string
  reservation_id: string
  stock_item_id: string | null
  catalog_item_id: string | null
  qty: number
}

/** stock_held_between(): what holds the caller's stock between two dates. */
export type StockHeldRow = {
  source: 'reservation' | 'request'
  kind: 'stock' | 'furniture'
  item_id: string
  qty: number
  start_date: string
  end_date: string
  label: string | null
  project_id: string | null
  reservation_id: string | null
}

// Migration 019 — Timetable & Run-Down

/** A team vendor put on a project by hand from the vendor's page (migration 094). */
export type DbProjectTeamVendor = {
  project_id: string
  vendor_id: string
  added_by: string | null
  added_at: string
}

/** A website link on a project, optionally shared with the couple (migration 097). password is plain text; null = no password. */
export type DbProjectLink = {
  id: string
  project_id: string
  label: string
  url: string
  shared_with_couple: boolean
  password: string | null
  position: number
  created_by: string | null
  created_at: string
  updated_at: string
}

export type DbTeamVendor = {
  id: string
  team_id: string
  name: string
  colour: string
  contact_name: string | null
  phone: string | null
  email: string | null
  instagram: string | null
  /** Migration 098: always stored with http(s)://. Copied from the vendor account when linked. */
  website: string | null
  notes: string | null
  /** Set when this vendor is a Venuria vendor account: name and contact details then come from it (read-only here). */
  rental_company_id: string | null
  /** The vendor's category from the team list (migration 075); null = no category yet. */
  category_id: string | null
  created_at: string
}

/** Migration 075: the team's shared category list (vendor categories, budget, later task tags). */
export type DbTeamCategory = {
  id: string
  team_id: string
  name: string
  sort_order: number
  created_at: string
}

export type DbProjectDay = {
  id: string
  project_id: string
  label: string
  day_date: string | null
  position: number
  created_at: string
}

export type DbTimetableBlock = {
  id: string
  project_id: string
  day_id: string
  title: string
  /** Minutes from midnight of the block's day: 0–1439, or 1440–1799 for a "+1" block starting after midnight (migration 073). */
  start_min: number
  /** Minutes from midnight of the same day; up to 1800 (06:00 next day). */
  end_min: number
  vendor_id: string | null
  person: string | null
  notes: string | null
  materials: string[]
  show_vendor: boolean
  show_contact: boolean
  show_instagram: boolean
  created_by: string | null
  created_at: string
  updated_at: string
  // Migration 071: what guests see on the day (set from the RSVP setup)
  guest_visible: boolean
  /** Migration 081: the vendor's category starts with "Transport". May overlap other guest items; live delays of other items do not move it. */
  is_transport: boolean
  /** Title for guests only; null = the block's own title. */
  guest_title: string | null
  /** Translations of the guest text, key 'title' (format of migration 055). */
  guest_translations: unknown
}

/** A live time change (migration 071): from the block starting at `from_min` on, everything moves by `minutes`. */
/** Migration 086: a person in a timetable activity. `label` is their name when added (vendors can't read the guest or planner tables). */
export type DbTimetableParticipant = {
  id: string
  block_id: string
  project_id: string
  kind: 'vendor' | 'guest' | 'team_member'
  vendor_id: string | null
  guest_id: string | null
  planner_id: string | null
  label: string
  /** Takes part for the whole activity; otherwise start_min/end_min are their own times (inside the activity). */
  full_activity: boolean
  start_min: number | null
  end_min: number | null
  position: number
  created_at: string
}

export type DbTimetableShift = {
  id: string
  project_id: string
  day_id: string
  from_min: number
  anchor_block_id: string | null
  label: string
  minutes: number
  /** The anchor was already running: its start stays, its end and everything after move. */
  extend: boolean
  created_by: string | null
  created_at: string
}

/** Per project and room: is the room a Seated or a Standing scene here, and an acknowledged over-the-limit note (migration 024). */
export type DbProjectRoomSetting = {
  id: string
  project_id: string
  room_id: string
  mode: 'seated' | 'standing'
  override_note: string | null
  override_load: number | null
  created_at: string
  updated_at: string
}

/** Which venue area is used for what on a project (migrations 096, 105: cocktail). room_id null = left blank on purpose. */
export type DbProjectAreaUse = {
  project_id: string
  use: 'ceremony' | 'cocktail' | 'dinner' | 'lunch' | 'welcome'
  room_id: string | null
  updated_by: string | null
  updated_at: string
}

/** Areas that share the same pieces of an item on a project (migration 106): ticked areas count once, at their largest. */
export type DbProjectItemReuse = {
  project_id: string
  catalog_item_id: string
  room_id: string
  created_at: string
}

/** inspo_images (migration 087). The file lives in the private `inspo-board` bucket, path {team_id}/{project_id}/{uuid}.jpg. */
export type DbInspoImage = {
  id: string
  project_id: string
  storage_path: string
  size_bytes: number
  uploaded_by: string | null
  uploaded_by_couple: boolean
  created_at: string
}
