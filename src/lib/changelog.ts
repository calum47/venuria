import type { AuthRole } from '@/lib/supabase/role'
import type { Locale } from '@/i18n/config'
import { CHANGELOG_ES } from '@/lib/changelogEs'

/**
 * User-facing release notes, shown by WhatsNewModal on the first visit after
 * a new entry ships. The modal groups the notes by `area`.
 *
 * Lives in the repo on purpose: an entry is added in the same commit as the
 * feature it describes, so the notes can never get ahead of (or behind) what
 * is actually deployed.
 *
 * Mechanics:
 * - `id` must be unique and must never change once shipped: it's what the
 *   "seen" marker stores. Convention: YYYY-MM-DD-slug. If an entry is ever
 *   removed or merged, add its id to SEEN_REPLACED below.
 * - Newest entry FIRST. The modal treats index 0 as the latest.
 * - `roles` restricts who sees an entry. Omit it for everyone. The couple area
 *   never shows the pop-up, so don't write entries for `client`.
 * - Every entry needs Spanish text in changelogEs.ts (`npm run check:messages`).
 *
 * How to write an entry (agreed with Calum, Dec 2026):
 * - Write for a planner, vendor or venue manager who wasn't there when it was
 *   built. Say what they can do now, where to find it, and why it helps.
 * - One entry per feature, filed under the area it belongs to. The title is
 *   the feature's name as a user would say it, without the area in front.
 * - Keep it short: one to four items, one or two sentences each. Use the
 *   labels exactly as they appear in the app.
 * - Leave out what users won't notice or need: bug fixes, visual polish
 *   (fonts, colours, spacing), renames, code, database or migration details.
 * - Something new that is polished later the same day (or before anyone used
 *   it) is described once, as it ended up. Edit the entry instead of adding a
 *   second one, as long as it hasn't been deployed yet.
 */
export type ChangelogArea =
  | 'general' | 'home' | 'projects' | 'floorPlan' | 'furniture' | 'guests' | 'rsvp' | 'timetable'
  | 'vendors' | 'payments' | 'tasks' | 'stock' | 'requests' | 'rooms' | 'couple' | 'pdf' | 'team' | 'admin'

/** Order the areas appear in the pop-up. Labels are in messages under WhatsNew.areas. */
export const CHANGELOG_AREAS: ChangelogArea[] = [
  'general', 'home', 'projects', 'floorPlan', 'furniture', 'guests', 'rsvp', 'timetable',
  'vendors', 'payments', 'tasks', 'stock', 'requests', 'rooms', 'couple', 'pdf', 'team', 'admin',
]

export type ChangelogEntry = {
  id: string
  date: string // ISO date
  area: ChangelogArea
  title: string
  items: string[]
  roles?: Exclude<AuthRole, null>[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: '2026-12-05-admin-hub',
    date: '2026-12-05',
    area: 'admin',
    roles: ['admin'],
    title: 'Home, Venues and deleting accounts',
    items: [
      'Admin now opens on Home, which shows database and file storage use against the plan limits, plus how many logins, projects, guests and RSVP answers there are. Creating accounts, venues and companies is in the side menu.',
      'Venues lists the venues that have no venue manager yet. Open one to add its areas, floor plans and restricted zones. Once a manager is linked, the venue is theirs to edit.',
      'Accounts, venues, vendors and rental companies can be deleted. The confirmation shows what will go, and you type the email or name to confirm. A venue or company that projects still use can\'t be deleted.',
    ],
  },
  {
    id: '2026-12-05-rsvp-per-event-v2',
    date: '2026-12-05',
    area: 'guests',
    roles: ['planner', 'admin'],
    title: 'Answers for each event',
    items: [
      'Guests can now say Yes or No to each event separately, for example the welcome dinner, the wedding and the brunch. Add the events under Answer form on the RSVP page.',
      'The wedding keeps its usual answers, including "Maybe", so seating and the diet count work as before.',
      'The guest list has a column for each event, with counts at the top. You can change any answer in the guest panel.',
      'Not every guest has to be at every event. In the guest panel, set a guest to "Not invited" for an event, and they won\'t be asked about it. The couple can do this from their own guest list too.',
    ],
  },
  {
    id: '2026-12-05-shared-chairs-between-areas',
    date: '2026-12-05',
    area: 'furniture',
    roles: ['planner'],
    title: 'Chairs used in two areas',
    items: [
      'If the ceremony chairs are carried to dinner, tick "Same pieces in both areas" on the Furniture page. They are counted once, so the totals and the PDF aren\'t doubled. With three or more areas, tick the ones that share.',
    ],
  },
  {
    id: '2026-12-05-ceremony-chairs',
    date: '2026-12-05',
    area: 'floorPlan',
    roles: ['planner'],
    title: 'Ceremony chairs',
    items: [
      'The Ceremony chairs button sets out rows of chairs, straight or in a semicircle, with an aisle down the middle. It shows in the area you chose for the Ceremony.',
      'The rows are one block. Click any chair to set the seats on each side of the aisle, add or remove rows, or bend a row. Drag the small diamond at the front to move the whole block.',
      'There is also a new Cocktail option when you choose what each area is used for.',
    ],
  },
  {
    id: '2026-12-05-plan-editor-editing',
    date: '2026-12-05',
    area: 'floorPlan',
    roles: ['planner'],
    title: 'Faster placing and editing',
    items: [
      'Click an item in the catalog to add it to the middle of the plan, or drag it in as before. New items go to the nearest free spot, away from walls, pillars and other furniture.',
      'Undo and redo with the arrows in the toolbar, or ⌘/Ctrl+Z and ⌘/Ctrl+Shift+Z. Copy and paste with ⌘/Ctrl+C and ⌘/Ctrl+V, or duplicate with ⌘/Ctrl+D. Tables keep their chairs.',
      'Select several items (Shift or ⌘ + click) and turn them together with the rotate handle, or 15° at a time with the buttons at the top left.',
      'Chairs now turn with their table, and a table pushed against a wall keeps its chairs out of the wall. A Sweetheart Table comes with its two chairs.',
      'On a tablet or a smaller screen, the tools show as icons. Hold the pointer over one to see its name.',
    ],
  },
  {
    id: '2026-12-05-vendors-list-detail-v2',
    date: '2026-12-05',
    area: 'vendors',
    roles: ['planner'],
    title: 'A new Vendors page',
    items: [
      'Vendors is now a list on the left with the chosen vendor\'s details beside it, so you can go down the list without leaving the page. A small dot marks vendors with no contact details yet.',
      'Save links with a password on a vendor\'s page, such as a photographer\'s private price list. Tick "Couples see it" to show a link to the couples of that vendor\'s weddings.',
    ],
  },
  {
    id: '2026-12-05-timetable-notes-one-column',
    date: '2026-12-05',
    area: 'timetable',
    roles: ['planner'],
    title: 'Notes that follow the people',
    items: [
      'Adding someone to an activity\'s People adds a line with their name to its Notes, and taking them out removes it. Vendor names in the notes show in each vendor\'s colour.',
      'The notes now show inside the activity on the timetable, and all vendors share one column next to Wedding guests, so the day is easier to read.',
    ],
  },
  {
    id: '2026-12-05-rename-rooms',
    date: '2026-12-05',
    area: 'rooms',
    roles: ['venue'],
    title: 'Rename your rooms',
    items: [
      'Pick a room and press Rename to change its name. Planners see the new name everywhere, including on the floor plan.',
    ],
  },
  {
    id: '2026-12-05-home-two-columns',
    date: '2026-12-05',
    area: 'home',
    roles: ['planner'],
    title: 'Home in two columns',
    items: [
      'Home lists your weddings on the left by wedding date, with Needs attention and Upcoming payments on the right.',
    ],
  },
  {
    id: '2026-12-05-vendor-project-sidebar',
    date: '2026-12-05',
    area: 'projects',
    roles: ['rental'],
    title: 'A side menu on each project',
    items: [
      'Projects you are on now have a menu on the left (Overview, Floor plan, Materials, Timetable, Documents), also in the floor plan, so every part is one click away.',
      'The Overview shows where things stand: items on the plans, requests waiting for you, the timetable and shared documents.',
    ],
  },
  {
    id: '2026-12-04-planner-reorganized-v2',
    date: '2026-12-04',
    area: 'home',
    roles: ['planner'],
    title: 'A simpler way around',
    items: [
      'Every project page, including the floor plan, has a menu on the left with all its sections. Fold it to icons with the button at its top. A new wedding opens on its Overview.',
      'The top bar has a project switcher (recent weddings first) and Search (Ctrl+K) for weddings, guests and vendors. Settings, your team and sign out are in the round menu on the right.',
      'Home and My projects are now one page. An overdue payment can be marked paid straight from Needs attention.',
      'Vendors on a project, with their requests and documents, are under Vendors. Payments and Budget are together. Run-down and Live day are views of the Timetable. Names, dates, assignees, the couple\'s login and Delete are in Project settings.',
      'Getting started on Home shows new planners around, and small "i" tips explain the busier pages. The old guided tour is gone.',
    ],
  },
  {
    id: '2026-12-04-project-links',
    date: '2026-12-04',
    area: 'projects',
    roles: ['planner'],
    title: 'Links on each wedding',
    items: [
      'Each project\'s Overview has a Links list for websites, such as the couple\'s wedding page, a gallery or a supplier portal. Tick "Needs a password?" to save the password with it. It only shows when you press Show or Copy.',
      'Links are private to the planners on the project. Press the eye to share one with the couple, and they see it, with its password, on their home page.',
    ],
  },
  {
    id: '2026-12-04-vendor-stock-reservations',
    date: '2026-12-04',
    area: 'stock',
    roles: ['rental'],
    title: 'Your stock, reservations and what is free',
    items: [
      'Every vendor has a Stock page with your products, prices, purchases and sales. Rental companies open on Furniture, vendors on Stock. In Settings, answer "Furniture to rent?" to show or hide the Furniture page.',
      'Reservations set items aside for a wedding or an outside client between two dates. After the event, Mark as used turns them into sales with the quantity really used.',
      'Availability shows, for any dates, how many of each item you have, how many are reserved and by whom, and how many are free.',
      'On a furniture request you can set the delivery and pickup dates, so the items count as taken for those whole days.',
    ],
  },
  {
    id: '2026-12-04-team-stock-reservations',
    date: '2026-12-04',
    area: 'stock',
    roles: ['planner'],
    title: 'Reserve stock for a date',
    items: [
      'Team stock has two new tabs. Reservations sets items aside for a wedding or an outside client between two dates, and Mark as used turns them into sales afterwards. Availability shows what is free on any dates.',
      'If your login is also a vendor, the planner side only shows your team\'s own weddings. Weddings you were added to as a vendor are on the vendor side.',
    ],
  },
  {
    id: '2026-12-04-area-uses',
    date: '2026-12-04',
    area: 'floorPlan',
    roles: ['planner'],
    title: 'Choose an area for each moment',
    items: [
      'The first time you open a new wedding\'s floor plan, you see the venue\'s areas with a photo, how many guests each holds seated and standing, and whether it is indoors. Pick the area for the Ceremony, Dinner, Lunch and Welcome. You can leave any of them blank.',
      'The area tabs show what each area is used for. Change it any time with Areas in the toolbar. An area used only for the Welcome counts standing guests; the others count seats.',
      'The floor plan reopens on the area you were last on.',
    ],
  },
  {
    id: '2026-12-04-area-photos',
    date: '2026-12-04',
    area: 'rooms',
    roles: ['venue'],
    title: 'A photo for each area',
    items: [
      'Add a photo to each area. Planners see it when they choose which area hosts each part of the wedding.',
    ],
  },
  {
    id: '2026-12-03-getting-started',
    date: '2026-12-03',
    area: 'home',
    roles: ['planner', 'rental', 'venue'],
    title: 'Getting started',
    items: [
      'Your home page shows a short "Getting started" list of first steps. Each step opens the right page and ticks itself off once done. Fold it to one line or hide it; planners can bring it back from Settings.',
    ],
  },
  {
    id: '2026-12-03-vendor-library-v2',
    date: '2026-12-03',
    area: 'vendors',
    roles: ['planner'],
    title: 'A Vendors page for your whole team',
    items: [
      'The new Vendors page lists every vendor your team works with, by category, with how many weddings each has done. Open one to see its contact details, saved documents and projects. You can also create a vendor there.',
      'Save a project document to its vendor with "Link to Vendor" in the document\'s menu, for example their payment details. From the vendor\'s page, add saved documents to the projects you choose, or switch on "Auto upload to new projects". Auto-added documents stay hidden from the couple until you show them.',
      'The Vendor field in Payments and in Contracts & other documents is a dropdown of your vendors, and you can still type a new name.',
    ],
  },
  {
    id: '2026-12-02-inspo-board-v2',
    date: '2026-12-02',
    area: 'projects',
    roles: ['planner'],
    title: 'An Inspo board for each wedding',
    items: [
      'Every project has an Inspo board. Add many pictures at once and see them as a gallery; click one to see it large.',
      'The couple has an Inspo tab in their own area and can add pictures too. They see all of them but can only delete their own.',
    ],
  },
  {
    id: '2026-12-02-timetable-activities-v2',
    date: '2026-12-02',
    area: 'timetable',
    roles: ['planner', 'rental'],
    title: 'Activities with people and their own times',
    items: [
      'Timetable blocks are now activities. Open one and add the vendors, guests (the Bride and Groom, say) and team members who take part. Each person is there for the whole activity or has their own start and end time.',
      'When you add people, the list shows your vendors, the Bride and Groom and your team. Type a name to find any other guest.',
      'The run-down shows one entry per activity, with everyone in it and their times. People in an activity are never shown to guests on the RSVP page.',
    ],
  },
  {
    id: '2026-12-02-payments-split-for-tabs-v2',
    date: '2026-12-02',
    area: 'payments',
    roles: ['planner'],
    title: 'Split payments and your own "For" list',
    items: [
      'Split a payment into several with "Split payment" in its menu, or tick "Split into several payments" when you add one. Each part has its own amount and due date.',
      '"Add transport charge" in a payment\'s menu adds a payment for the same vendor; you only enter the amount and due date.',
      'The "For" field is a dropdown you can also type in. Choose "Add to my list" to keep a new entry for next time.',
      'Payments and Contracts & other documents are now two tabs. Files attached to a payment also show under their vendor in the documents.',
    ],
  },
  {
    id: '2026-12-02-guest-staff-hotel-couple',
    date: '2026-12-02',
    area: 'guests',
    roles: ['planner'],
    title: 'Staff, hotel suggestions, and Bride / Groom',
    items: [
      'A new Staff tab in the guest list holds the people your vendors bring, grouped by vendor, with their dietary needs. They are included in the diet count and the caterer\'s headcount.',
      'If a partner, parent or child already has a hotel booked, the guest\'s Hotel section suggests the same stay. Accept or turn it down; a turned-down suggestion doesn\'t come back.',
      'Guests can be marked Bride or Groom, next to VIP. Two per project, so both can be Bride or both Groom.',
    ],
  },
  {
    id: '2026-12-02-home-my-projects-hub',
    date: '2026-12-02',
    area: 'home',
    roles: ['planner'],
    title: 'A new Home and My projects',
    items: [
      'Signing in, or clicking the Venuria logo, opens Home, which shows the year\'s weddings on a timeline, what needs your attention, your projects and the payments calendar.',
      'My projects has a card per wedding with a countdown and RSVP progress. Leads and Managers can also see the whole team\'s.',
      'Each project page starts with the days to go and a short list of what needs attention.',
    ],
  },
  {
    id: '2026-12-02-pdf-redesign',
    date: '2026-12-02',
    area: 'pdf',
    roles: ['planner'],
    title: 'A redesigned PDF',
    items: [
      'The PDF has a lighter look. Your team\'s fonts, colours and logo still apply. The cover shows the guest schedule.',
      'Table close-ups show each guest next to their numbered seat, with their diet, Child or Baby, the table setting and the table note.',
      'VIPs & speeches show the table and seat. The guest list has A–Z dividers.',
    ],
  },
  {
    id: '2026-12-01-tasks-v2',
    date: '2026-12-01',
    area: 'tasks',
    roles: ['planner'],
    title: 'Tasks for your team',
    items: [
      'Each project has Tasks, and My tasks shows everything assigned to you. Each task belongs to one person. Members see their own; Managers and Leads see all and can assign them.',
      'Tag tasks with a vendor or a category and group the board by them. A task can have a due date, and the bell reminds you.',
      'When someone else writes an update on your task, it moves to "Updated". Updates are kept with who wrote them and when.',
    ],
  },
  {
    id: '2026-12-01-big-screens-team-stock',
    date: '2026-12-01',
    area: 'general',
    roles: ['planner', 'rental', 'venue', 'admin'],
    title: 'Made for bigger screens',
    items: [
      'On large monitors, pages, text and side panels are larger and use more of the screen. The floor plan opens filling the whole canvas.',
    ],
  },
  {
    id: '2026-12-01-couple-access-v2',
    date: '2026-12-01',
    area: 'couple',
    roles: ['planner'],
    title: 'A login for the couple',
    items: [
      'Couple access creates one joint login for the couple, for that wedding only. You get a link to send them, and they set their own password. The same place gives a new link if they forget it, or removes their access.',
      'The couple can seat guests on the plan (but not move furniture), add and remove guests before the RSVP goes out, and read the timetable and budget.',
      'Tick "Couple sees it" on a payment or document to show it to them. They can upload proof of a payment, and you get a notification.',
      'When you open Guests or the floor plan, you see what the couple added, removed or moved since you last looked.',
    ],
  },
  {
    id: '2026-12-01-diet-count',
    date: '2026-12-01',
    area: 'guests',
    roles: ['planner'],
    title: 'Diet count for the caterer',
    items: [
      'The Diet count page reads every guest\'s dietary answer into short labels (Vegetarian, Gluten-free, Nut allergy…) and counts them. "Copy for the caterer" copies the list.',
      'It only runs when you click, and only sends the answers, never guest names. You can correct any reading, and the counts use your correction.',
    ],
  },
  {
    id: '2026-12-01-budget',
    date: '2026-12-01',
    area: 'payments',
    roles: ['planner'],
    title: 'Budget and vendor categories',
    items: [
      'Set the couple\'s total budget and see what is paid, planned and left, worked out from Payments. A chart shows where the money goes by vendor category.',
      'Your team has one list of vendor categories (Venue, Catering, Hotels…). Rename or add to it on the Budget page. Each payment\'s vendor comes from your vendor list.',
    ],
  },
  {
    id: '2026-12-01-rsvp-day-of-v2',
    date: '2026-12-01',
    area: 'rsvp',
    roles: ['planner'],
    title: 'The RSVP link on the day',
    items: [
      'On the wedding day, the RSVP link shows the day\'s schedule and the venue map instead of the form. Choose which timetable items guests see under "On the day". As each item ends, it is crossed out and the next one is highlighted.',
      '"Find your seat" lets guests type their name to see their table, their seat, who sits with them and where the table is. It opens at the time you choose. Tables show their label, like "Olivo", or their number.',
      'Live day, made for your phone, lets you move times on the day ("Dinner +20 min") and swap guests between seats. Guests, vendors and the run-down get the new times within a minute.',
    ],
  },
  {
    id: '2026-12-01-rsvp-companions',
    date: '2026-12-01',
    area: 'rsvp',
    roles: ['planner'],
    title: '"Who\'s coming with you?" replaces the plus-one',
    items: [
      'Guests can answer for their partner, children or others in the same form. Each person gets their own answer and shows as "Partner of…", "Kid of…" or "Guest of…".',
      'In the RSVP settings, choose whether guests may answer for others on the list or add people who aren\'t on it, and which age groups are asked for children.',
      'You\'re only asked to review what matters, such as someone not on the list or a change of attendance. "Reject" marks people the couple doesn\'t want.',
    ],
  },
  {
    id: '2026-11-29-project-assignment',
    date: '2026-11-29',
    area: 'projects',
    roles: ['planner'],
    title: 'Who sees which project',
    items: [
      '"Your projects" lists the projects you are assigned to. Every other project you can see is under "Team projects".',
      'Public projects are visible to everyone on your team. Private projects are visible only to the people assigned and the team Manager. A new project assigns its creator, and always keeps at least one person.',
    ],
  },
  {
    id: '2026-11-28-vendor-requests',
    date: '2026-11-28',
    area: 'vendors',
    roles: ['planner'],
    title: 'Work with vendors inside each project',
    items: [
      'Add the vendors working on a wedding to its project. They can look at the materials, the floor plan, the timetable and the run-down, read-only. They never see guests or payments, and their access ends when you remove them.',
      'Vendors with a Venuria account fill in their own contact details, and these show in your timetable and stay up to date.',
      'Open a request per topic for each vendor, for example "Flowers". The files and notes you and the vendor send sit together in the request, with Accept or Request changes on proposals and new versions kept.',
      'On a PDF a vendor sends, "Add payments from this document (AI)" fills in the payments for you to check before saving.',
    ],
  },
  {
    id: '2026-11-28-vendor-projects',
    date: '2026-11-28',
    area: 'projects',
    roles: ['rental'],
    title: 'The projects you work on',
    items: [
      'When a planner adds you to a project, it appears under "Projects you\'re on". You can look at its materials, floor plan, timetable and run-down, read-only.',
      'In each project, Documents and notes shows your requests from the planner. Send proposals, contract drafts, invoices and new versions, and reply in notes. "Read with AI" suggests a document\'s name and type from the PDF. Your own bell tells you about the planner\'s notes and decisions.',
    ],
  },
  {
    id: '2026-11-28-rsvp-readable-link',
    date: '2026-11-28',
    area: 'rsvp',
    roles: ['planner'],
    title: 'A readable RSVP link',
    items: [
      'New RSVP links show the couple\'s names and the wedding date, followed by a random code that keeps the link private. Links you already sent keep working.',
    ],
  },
  {
    id: '2026-11-28-rsvp-day-by-day-v2',
    date: '2026-11-28',
    area: 'rsvp',
    roles: ['planner'],
    title: 'Day by day and "The big day"',
    items: [
      'Add a Day by day programme to the RSVP page, with an entry for each moment of the weekend (day, time, title, place, a short description and a label such as the dress code).',
      '"The big day" puts the wedding-day schedule and the venue map together. You can rename the section.',
      'The page uses more of the width on tablets and computers.',
    ],
  },
  {
    id: '2026-11-28-rsvp-translations',
    date: '2026-11-28',
    area: 'rsvp',
    roles: ['planner'],
    title: 'Your text in the guest\'s language',
    items: [
      'When a guest switches language on the RSVP page, the text you wrote switches too. Translations into Spanish, English and French are made when you save. Names and addresses stay as written.',
    ],
  },
  {
    id: '2026-11-28-rsvp-map',
    date: '2026-11-28',
    area: 'rsvp',
    roles: ['planner'],
    title: 'A map of the venue and hotels',
    items: [
      'Switch on Map to show the venue and your recommended hotels on the RSVP page. Places are found from their Google Maps link or address. Guests tap a hotel to see its details and distance from the venue.',
    ],
  },
  {
    id: '2026-11-28-table-closeups',
    date: '2026-11-28',
    area: 'pdf',
    roles: ['planner'],
    title: 'Table close-ups',
    items: [
      'The PDF has a Table close-ups section, each table zoomed in with its numbered chairs and the guest in each one.',
      'The summary shows what the venue can really cover and marks the rest "Not covered yet".',
    ],
  },
  {
    id: '2026-11-28-item-requests-planner',
    date: '2026-11-28',
    area: 'furniture',
    roles: ['planner'],
    title: 'Rent items from vendors',
    items: [
      'In the project summary, choose how many chairs, tables or plates to rent from each vendor. You see how many each one still has free on your date. Whatever you don\'t rent comes from the venue.',
      'Each choice becomes a request the vendor accepts, partly accepts or declines. The summary shows the answer next to each vendor.',
    ],
  },
  {
    id: '2026-11-28-item-requests-vendor',
    date: '2026-11-28',
    area: 'requests',
    roles: ['rental'],
    title: 'Answer what planners ask you for',
    items: [
      'The Requests page lists what planners ask you for, with the project, the date and how many you have free that day. Accept all, accept part, or decline.',
      'Settings holds your contact person, phone, email and Instagram accounts. Planners who add you to a project see them, always up to date.',
    ],
  },
  {
    id: '2026-11-28-map-fit',
    date: '2026-11-28',
    area: 'floorPlan',
    roles: ['planner'],
    title: 'Opens fitted to the screen',
    items: [
      'The floor plan opens with the whole room centred. Click the zoom percentage to fit it again.',
      'The 3D view is hidden while it is being finished.',
    ],
  },
  {
    id: '2026-11-28-stronger-passwords',
    date: '2026-11-28',
    area: 'general',
    title: 'Stronger passwords',
    items: [
      'New passwords need at least 8 characters, with an upper-case letter, a number and a symbol. Your current password keeps working.',
    ],
  },
  {
    id: '2026-11-28-new-projects-public',
    date: '2026-11-28',
    area: 'projects',
    roles: ['planner'],
    title: 'New projects are visible to your team',
    items: [
      'New projects start as Public. Your whole team can look at them, but only the people assigned, Leads and Managers can edit. Make a project private from its settings.',
    ],
  },
  {
    id: '2026-11-27-auto-arrange-flexible-v2',
    date: '2026-11-27',
    area: 'floorPlan',
    roles: ['planner'],
    title: 'A more flexible Auto-Arrange',
    items: [
      'Pick any mix of dining tables and press Arrange. The seats no longer need to match your guest list. Tables are spread evenly across the free floor, each with its full set of chairs.',
      'Select a chair or table and press Delete (Backspace on a Mac) to remove it.',
    ],
  },
  {
    id: '2026-11-27-editor-pan-select-v2',
    date: '2026-11-27',
    area: 'floorPlan',
    roles: ['planner'],
    title: 'Easier to move around',
    items: [
      'Drag an empty part of the floor plan to move around. Hold Ctrl (or ⌘) and drag a box to select several items. Pinch or scroll to zoom.',
      'Rotation and seating sit in one box. Tables turn to any of 8 angles, including diagonals.',
    ],
  },
  {
    id: '2026-11-27-stock-tiles',
    date: '2026-11-27',
    area: 'stock',
    roles: ['planner', 'rental'],
    title: 'Clearer stock numbers',
    items: [
      'The top of your stock page shows what your stock cost, the profit so far, products running low and reusable items out with clients. Each product shows its average cost, price, margin and sales.',
    ],
  },
  {
    id: '2026-11-27-vendor-account',
    date: '2026-11-27',
    area: 'general',
    roles: ['planner', 'rental'],
    title: 'Planner and Vendor on one login',
    items: [
      'If you are a planner and also run a vendor business, one account can do both. Use the Planner ⇄ Vendor switch at the top. Your stock is the same on both sides.',
    ],
  },
  {
    id: '2026-11-27-projects-assignees-payments',
    date: '2026-11-27',
    area: 'projects',
    roles: ['planner', 'admin'],
    title: 'Several people per project, and every payment in one place',
    items: [
      'A project can be assigned to several teammates. Leads and Managers can filter projects by teammate.',
      'My projects shows every payment, paid and pending, as a calendar or a list.',
    ],
  },
  {
    id: '2026-11-27-export-look-and-logo',
    date: '2026-11-27',
    area: 'pdf',
    roles: ['planner', 'admin'],
    title: 'Your own look and logo',
    items: [
      'Managers can style the team\'s PDFs in Settings (font, sizes, accent colour, spacing), with a live preview. Upload your logo once and it prints on every page and on the floor plan image.',
    ],
  },
  {
    id: '2026-11-26-plan-export-jpg',
    date: '2026-11-26',
    area: 'floorPlan',
    roles: ['planner', 'admin'],
    title: 'Floor plan export as JPG',
    items: [
      'Export downloads the room as a JPG with a white background, which is smaller and opens anywhere.',
    ],
  },
  {
    id: '2026-11-26-stock-avg-cost-member-privacy',
    date: '2026-11-26',
    area: 'stock',
    roles: ['planner', 'admin'],
    title: 'Average cost, and prices hidden from Members',
    items: [
      'A product\'s cost is now an average of all its purchases, weighted by quantity.',
      'Members no longer see costs, prices, margins or profit, and Purchases is for Managers and Leads only.',
    ],
  },
  {
    id: '2026-11-26-guest-multi-select',
    date: '2026-11-26',
    area: 'guests',
    roles: ['planner', 'admin'],
    title: 'Delete several guests at once',
    items: [
      'Tick guests in the guest list and choose "Delete selected…". You\'re asked to confirm first.',
    ],
  },
  {
    id: '2026-11-21-table-settings-v2',
    date: '2026-11-21',
    area: 'floorPlan',
    roles: ['planner', 'admin'],
    title: 'Table settings',
    items: [
      'Select a table and choose what goes on it in Table setting, such as plates, cutlery, glasses, candles and flowers. They are drawn on the floor plan when you zoom in.',
      'Save your usual combinations as templates for the whole team, and apply one to a table or to every table in the room.',
      'The project summary counts what the table settings need and shows what is short against the venue and rental stock.',
    ],
  },
  {
    id: '2026-11-21-rsvp-wedding-look-v2',
    date: '2026-11-21',
    area: 'rsvp',
    roles: ['planner', 'admin'],
    title: 'Make the RSVP page your own',
    items: [
      'The RSVP page opens with your cover photo and the couple\'s names, followed by a welcome note, the schedule, the answer form, the area and hotels.',
      'Add "Getting there & the area" with your own text and photos, and up to 8 recommended hotels. Any section can be switched off. "Preview page" shows exactly what guests see.',
      'In Settings, the Manager adds the company name and a contact email, shown to guests as the people responsible for their data.',
    ],
  },
  {
    id: '2026-11-21-project-names-and-delete',
    date: '2026-11-21',
    area: 'projects',
    roles: ['planner', 'admin'],
    title: 'Couple names and deleting projects',
    items: [
      'Projects are titled by the couple\'s names. Add or change them from the project.',
      'Delete a project from its settings. It is permanent, and only its creator, a Lead or a Manager can do it.',
    ],
  },
  {
    id: '2026-11-21-notification-bell-v2',
    date: '2026-11-21',
    area: 'general',
    roles: ['planner', 'admin'],
    title: 'Notification bell',
    items: [
      'The bell in the top bar shows what needs your attention, such as guests to review and payments due in the next 7 days or overdue. No emails are sent.',
    ],
  },
  {
    id: '2026-11-20-rsvp-link',
    date: '2026-11-20',
    area: 'rsvp',
    roles: ['planner', 'admin'],
    title: 'One RSVP link for all your guests',
    items: [
      'Each project has one RSVP link to send to every guest. Guests type their name, and answer in Spanish, English or French, with no account needed.',
      'The guest list shows each answer and lets you filter by it. Guests who aren\'t on your list are added and marked "To review".',
    ],
  },
  {
    id: '2026-11-20-capacity-vendors-reusable',
    date: '2026-11-20',
    area: 'floorPlan',
    roles: ['planner', 'admin'],
    title: 'Room capacity',
    items: [
      'The toolbar shows how many seats you\'ve used against the room\'s capacity. Going over gives a warning, and you can continue after writing a note.',
    ],
  },
  {
    id: '2026-11-20-reusable-stock',
    date: '2026-11-20',
    area: 'stock',
    roles: ['planner', 'admin'],
    title: 'Reusable items',
    items: [
      'Mark a product as Reusable if it comes back after each wedding. A Manager or Lead later confirms how many came back, so losses are recorded.',
    ],
  },
  {
    id: '2026-11-20-venue-capacity',
    date: '2026-11-20',
    area: 'rooms',
    roles: ['venue'],
    title: 'Set the capacity of each room',
    items: [
      'In your room settings, enter how many people each room holds seated and standing. Planners see the limit in their projects and get a warning if they go over it.',
    ],
  },
  {
    id: '2026-11-16-timetable-rundown',
    date: '2026-11-16',
    area: 'timetable',
    roles: ['planner', 'admin'],
    title: 'Timetable and run-down',
    items: [
      'Each project has a Timetable, an hourly calendar for each event day. Click to add a block, drag to move or resize it, and tag it with a vendor.',
      'The run-down shows the same schedule as a list for the day itself, with vendor contacts, the person in charge, notes and materials. Print it or save it as a PDF.',
    ],
  },
  {
    id: '2026-11-16-guest-list-details-v2',
    date: '2026-11-16',
    area: 'guests',
    roles: ['planner', 'admin'],
    title: 'Guest details',
    items: [
      'Every guest in one table with their photo, family, diet, seat and hotel. Search it or filter by VIPs, speeches, dietary needs or guests without a seat.',
      'Click a guest to add a photo, mark them VIP or giving a speech, link family members and record their hotel nights.',
      'Guests without a seat are flagged "Needs a seat" (never babies).',
    ],
  },
  {
    id: '2026-11-16-project-page-payments',
    date: '2026-11-16',
    area: 'payments',
    roles: ['planner', 'admin'],
    title: 'Payments and documents',
    items: [
      'Add each payment with its vendor, amount and due date, and mark it paid. See what is due, overdue or paid, as a list or a calendar.',
      'Attach a receipt to a payment and keep contracts and other files with the project. Files are private to your team.',
    ],
  },
  {
    id: '2026-09-18-stock-tracking',
    date: '2026-09-18',
    area: 'stock',
    roles: ['planner', 'admin'],
    title: 'Your own stock',
    items: [
      'Keep your own products, such as welcome bags and favours, separate from the floor plan catalog. Log purchases, sales and orders, and the counts update by themselves. The whole team shares one stock.',
    ],
  },
  {
    id: '2026-09-18-team-invites-v2',
    date: '2026-09-18',
    area: 'team',
    roles: ['planner', 'admin'],
    title: 'Work as a team',
    items: [
      'Managers invite colleagues from My team with a one-time link, as a Member or a Lead, and can change their role or remove them.',
      'Projects are shared with your team. Managers and Leads assign them, and any project can be made private.',
      'Opening a project someone else worked on shows what changed since your last visit.',
    ],
  },
  {
    id: '2026-09-18-event-dates',
    date: '2026-09-18',
    area: 'projects',
    roles: ['planner', 'admin'],
    title: 'Event date and due-by date',
    items: [
      'Each project has an event date, and projects are sorted soonest first with a countdown. The due-by date is when the layout should be locked with the venue and rental companies.',
    ],
  },
  {
    id: '2026-09-18-zones',
    date: '2026-09-18',
    area: 'floorPlan',
    roles: ['planner', 'admin'],
    title: 'Zones',
    items: [
      'Paint named areas onto a room, such as the dance floor, bar or photo booth, as a rectangle or a free shape. Auto-Arrange keeps tables out of them.',
    ],
  },
  {
    id: '2026-09-18-auto-arrange',
    date: '2026-09-18',
    area: 'floorPlan',
    roles: ['planner', 'admin'],
    title: 'Auto-Arrange and the Sweetheart Table',
    items: [
      'Auto-Arrange lays out the tables you choose inside the room, clear of walls, obstacles and what you\'ve already placed. Everything it places can be moved or deleted as usual.',
      'The Sweetheart Table is a two-seat table for the couple. "Balance around the Sweetheart Table" mirrors the other tables either side of it.',
    ],
  },
]

/**
 * Ids of notes that were merged or removed when the notes were rewritten (Dec 2026),
 * mapped to the newest current entry the reader had already seen in full. Keeps the
 * "seen" marker of existing users working, so nobody gets old notes shown again.
 */
const SEEN_REPLACED: Record<string, string> = {
  '2026-12-05-rsvp-event-not-invited': '2026-12-05-rsvp-per-event-v2',
  '2026-12-05-rsvp-per-event': '2026-12-05-shared-chairs-between-areas',
  '2026-12-05-ceremony-rows-group-turn': '2026-12-05-ceremony-chairs',
  '2026-12-05-vendor-links': '2026-12-05-vendors-list-detail-v2',
  '2026-12-05-vendors-list-detail': '2026-12-05-rename-rooms',
  '2026-12-05-floor-plan-toolbar': '2026-12-04-planner-reorganized-v2',
  '2026-12-05-planner-new-look': '2026-12-04-planner-reorganized-v2',
  '2026-12-04-tour-retired': '2026-12-04-planner-reorganized-v2',
  '2026-12-04-planner-small-changes': '2026-12-04-vendor-stock-reservations',
  '2026-12-04-planner-reorganized': '2026-12-03-getting-started',
  '2026-12-02-tour-sample-timetable': '2026-12-03-vendor-library-v2',
  '2026-12-02-timetable-people-picker': '2026-12-02-timetable-activities-v2',
  '2026-12-02-payments-transport-charge': '2026-12-02-payments-split-for-tabs-v2',
  '2026-12-03-vendor-library': '2026-12-02-guest-staff-hotel-couple',
  '2026-12-02-payments-split-for-tabs': '2026-12-02-guest-staff-hotel-couple',
  '2026-12-02-inspo-board': '2026-12-02-home-my-projects-hub',
  '2026-12-02-timetable-activities': '2026-12-02-home-my-projects-hub',
  '2026-12-01-tasks-updated-status': '2026-12-01-tasks-v2',
  '2026-12-01-tour-refresh': '2026-12-01-couple-access-v2',
  '2026-12-01-couple-notices': '2026-12-01-couple-access-v2',
  '2026-12-01-task-reminders': '2026-12-01-diet-count',
  '2026-12-01-couple-access': '2026-12-01-diet-count',
  '2026-12-01-tasks': '2026-12-01-budget',
  '2026-12-01-seat-finder-labels': '2026-12-01-rsvp-day-of-v2',
  '2026-12-01-rsvp-day-of': '2026-12-01-rsvp-companions',
  '2026-11-28-vendor-ai': '2026-11-28-rsvp-readable-link',
  '2026-11-28-vendor-documents': '2026-11-28-rsvp-readable-link',
  '2026-11-28-vendor-threads': '2026-11-28-rsvp-readable-link',
  '2026-11-28-rsvp-wide-layout': '2026-11-28-rsvp-day-by-day-v2',
  '2026-11-28-rsvp-big-day': '2026-11-28-rsvp-translations',
  '2026-11-28-rsvp-day-by-day': '2026-11-28-rsvp-translations',
  '2026-11-28-vendor-in-timetable-fix': '2026-11-28-map-fit',
  '2026-11-28-editor-back-and-settings': '2026-11-28-map-fit',
  '2026-11-28-item-sources': '2026-11-28-stronger-passwords',
  '2026-11-28-map-fit-and-instagrams': '2026-11-28-stronger-passwords',
  '2026-11-28-vendor-contacts-planner': '2026-11-28-stronger-passwords',
  '2026-11-28-vendor-contacts-vendor': '2026-11-28-stronger-passwords',
  '2026-11-28-vendors-on-projects-planner': '2026-11-28-stronger-passwords',
  '2026-11-28-vendors-on-projects-vendor': '2026-11-28-stronger-passwords',
  '2026-11-28-3d-hidden-shorter-tour': '2026-11-28-stronger-passwords',
  '2026-11-28-last-page-and-practice-project': '2026-11-28-stronger-passwords',
  '2026-11-28-guided-tour': '2026-11-28-stronger-passwords',
  '2026-11-27-auto-arrange-dining-only': '2026-11-27-auto-arrange-flexible-v2',
  '2026-11-27-auto-arrange-even-spread': '2026-11-27-editor-pan-select-v2',
  '2026-11-27-auto-arrange-flexible': '2026-11-27-editor-pan-select-v2',
  '2026-11-27-rotation-and-seating': '2026-11-27-editor-pan-select-v2',
  '2026-11-27-editor-pan-select': '2026-11-27-stock-tiles',
  '2026-11-21-table-settings-summary': '2026-11-21-table-settings-v2',
  '2026-11-21-table-settings-on-plan': '2026-11-21-rsvp-wedding-look-v2',
  '2026-11-21-table-settings': '2026-11-21-rsvp-wedding-look-v2',
  '2026-11-21-rsvp-data-controller': '2026-11-21-rsvp-wedding-look-v2',
  '2026-11-21-rsvp-wedding-look': '2026-11-21-notification-bell-v2',
  '2026-11-21-fresh-look': '2026-11-21-notification-bell-v2',
  '2026-11-21-notification-bell': '2026-11-20-rsvp-link',
  '2026-11-21-rsvp-page-content': '2026-11-20-rsvp-link',
  '2026-11-16-stock-roles-seats-png': '2026-11-16-guest-list-details-v2',
  '2026-11-16-guest-list-details': '2026-11-16-project-page-payments',
  '2026-09-18-project-sharing': '2026-09-18-team-invites-v2',
  '2026-09-18-team-invites': '2026-09-18-event-dates',
  '2026-09-18-teams-nav': '2026-09-18-event-dates',
}

/** The entry's title and items in the user's language (English until a translation exists). */
export function localizedEntry(entry: ChangelogEntry, locale: Locale): { title: string; items: string[] } {
  if (locale === 'es') {
    const es = CHANGELOG_ES[entry.id]
    if (es) return es
  }
  return { title: entry.title, items: entry.items }
}

export function entriesForRole(role: AuthRole): ChangelogEntry[] {
  return CHANGELOG.filter((e) => !e.roles || (role !== null && e.roles.includes(role)))
}

/**
 * Entries this role hasn't seen. `lastSeenId` is the id stored on the user;
 * entries newer than it (earlier in the array) are unseen, whatever role the
 * marker's entry was for. With no marker at all (first ever visit, or an
 * account that predates this feature) only the latest entry is returned:
 * dumping the whole backlog on someone is noise.
 */
export function unseenEntries(role: AuthRole, lastSeenId: string | null | undefined): ChangelogEntry[] {
  const visible = entriesForRole(role)
  if (!lastSeenId) return visible.slice(0, 1)
  const seenId = SEEN_REPLACED[lastSeenId] ?? lastSeenId
  const seenAt = CHANGELOG.findIndex((e) => e.id === seenId)
  if (seenAt === -1) return visible.slice(0, 1)
  return visible.filter((e) => CHANGELOG.indexOf(e) < seenAt)
}

/** Entries grouped by area, in CHANGELOG_AREAS order; each group keeps newest first. */
export function groupByArea(entries: ChangelogEntry[]): { area: ChangelogArea; entries: ChangelogEntry[] }[] {
  return CHANGELOG_AREAS
    .map((area) => ({ area, entries: entries.filter((e) => e.area === area) }))
    .filter((g) => g.entries.length > 0)
}

/**
 * Pages where the "What's new" pop-up may open: only the signed-in app areas.
 * It must never appear on the login page, the invite page, the home redirect or
 * the guest RSVP pages — even when an old session is still stored in the browser
 * — so it is an allow-list, not a deny-list. Skipping does not mark anything as
 * seen, so the notes still show on the next signed-in page.
 */
// Not in the couple's area (/client): release notes are written for the team, not for couples (Calum, Dec 2026).
const WHATS_NEW_PREFIXES = ['/planner', '/venue', '/rental', '/admin', '/editor']

export function whatsNewAllowedOn(pathname: string | null): boolean {
  if (!pathname) return false
  return WHATS_NEW_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'))
}
