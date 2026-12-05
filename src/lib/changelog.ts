import type { AuthRole } from '@/lib/supabase/role'
import type { Locale } from '@/i18n/config'
import { CHANGELOG_ES } from '@/lib/changelogEs'

/**
 * User-facing release notes, shown by WhatsNewModal on the first visit after
 * a new entry ships.
 *
 * Lives in the repo on purpose: an entry is added in the same commit as the
 * feature it describes, so the notes can never get ahead of (or behind) what
 * is actually deployed. If non-technical editing is ever needed, move this
 * array to a table — the modal only cares about the array.
 *
 * Rules:
 * - `id` must be unique and must never change once shipped — it's what the
 *   "seen" marker stores. Convention: YYYY-MM-DD-slug.
 * - Newest entry FIRST. The modal treats index 0 as the latest.
 * - `roles` restricts who sees an entry. Omit it for everyone. A Venue user
 *   doesn't need to hear about a Planner-only editor feature.
 * - Write for the person using the app, not for the changelog in Notion —
 *   no table names, migration numbers, or internals.
 */
export type ChangelogEntry = {
  id: string
  date: string // ISO date, display only
  title: string
  items: string[]
  roles?: Exclude<AuthRole, null>[]
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: '2026-12-05-admin-hub',
    date: '2026-12-05',
    title: 'Admin: Home, Venues and deleting test data',
    roles: ['admin'],
    items: [
      'Admin now opens on Home: database and file storage against the plan limits, plus logins, projects, guests and RSVP answers. Creating accounts, venues and companies moved to the side menu; RSVP Lookups has its own page.',
      'Venues lists the venues with no venue manager yet. Open one to add its areas, floor plans and restricted zones. Once a manager is linked, the venue is theirs to edit.',
      'Accounts, venues, vendors and rental companies can be deleted. The confirmation shows what goes, and you type the email or name to confirm. A venue or company used by projects can\'t be deleted.',
    ],
  },
  {
    id: '2026-12-05-rsvp-event-not-invited',
    date: '2026-12-05',
    title: 'Not every guest at every event',
    roles: ['planner', 'admin'],
    items: [
      'A guest can be left out of an extra event, like the brunch: pick "Not invited" for that event in the guest panel. The couple can do it from their guest list too.',
      'On the RSVP page, guests are only asked about the events they are invited to.',
    ],
  },
  {
    id: '2026-12-05-rsvp-event-not-invited-couple',
    date: '2026-12-05',
    title: 'Choose who comes to each event',
    roles: ['client'],
    items: [
      'In Guests, click an event next to a guest (for example the brunch) to leave them out of it. Click again to invite them back.',
      'Your guests are only asked about the events they are invited to.',
    ],
  },
  {
    id: '2026-12-05-rsvp-per-event',
    date: '2026-12-05',
    title: 'RSVP for each event',
    roles: ['planner', 'admin'],
    items: [
      'Guests can now say Yes or No to each event separately, for example the welcome event, the wedding and the brunch. Add the events under Answer form on the RSVP page.',
      'The wedding keeps its usual answer (including "not sure yet"), so seats and the diet count work as before.',
      'The guest list shows a column per event, with counts at the top. You can change any answer in the guest panel.',
      'The couple can rename the events and see the answers in their own guest list.',
    ],
  },
  {
    id: '2026-12-05-rsvp-per-event-couple',
    date: '2026-12-05',
    title: 'Answers for each event',
    roles: ['client'],
    items: [
      'When your planner adds more than one event (for example a welcome dinner or a brunch), your guests answer for each one, and you see their answers in Guests.',
      'You can rename the events there too.',
    ],
  },
  {
    id: '2026-12-05-shared-chairs-between-areas',
    date: '2026-12-05',
    title: 'Furniture: chairs reused between areas',
    roles: ['planner'],
    items: [
      'On the Furniture page, an item placed in two areas has a "Same pieces in both areas" tick (with three or more, tick the areas that share). Use it for Ceremony chairs carried to Dinner: they count once, at the largest, so the totals and the PDF are not doubled.',
      'The Ceremony chairs button now shows only in the area chosen for the Ceremony.',
    ],
  },
  {
    id: '2026-12-05-ceremony-rows-group-turn',
    date: '2026-12-05',
    title: 'Plan Editor: ceremony rows and turning groups',
    roles: ['planner'],
    items: [
      'Ceremony chairs are now one block you can shape: click any of its chairs to set the seats left and right of the aisle on each row, add or remove rows, and bend each row on its own. The small diamond marks the front; drag it to move the block.',
      'Select several items and turn them together with the handle, or 15° at a time with the buttons at the top left. Tables keep their chairs.',
    ],
  },
  {
    id: '2026-12-05-plan-editor-editing',
    date: '2026-12-05',
    title: 'Plan Editor: faster placing and editing',
    roles: ['planner'],
    items: [
      'Click an item in the catalog to add it in the middle of the plan. Dragging still works.',
      'Anything you add lands on the nearest free spot, clear of walls, pillars and other furniture.',
      'Undo and redo with the arrows in the toolbar, or ⌘/Ctrl+Z and ⌘/Ctrl+Shift+Z.',
      'Copy and paste with ⌘/Ctrl+C and ⌘/Ctrl+V, or duplicate with ⌘/Ctrl+D. Tables come with their chairs.',
      'New Ceremony chairs button: rows in straight lines or in a semicircle, with a centre aisle.',
      'Shift or ⌘ + click adds an item to the selection.',
      'A Sweetheart Table now comes with its two chairs straight away.',
      'Chairs now turn with their table, also after you switch chair sides, and a table pushed against a wall keeps its chairs out of it.',
      'New Cocktail option when you choose what each area is used for.',
    ],
  },
  {
    id: '2026-12-05-vendor-links',
    date: '2026-12-05',
    title: 'Vendor links and Payments',
    roles: ['planner'],
    items: [
      'Links with a password now live on the vendor’s page, not on the project Overview. Add as many as you need, such as a photographer’s private price page. Tick “Couples see it” to show a link to the couples of that vendor’s weddings.',
      'Money is now called Payments. The project switcher and search show new projects straight away. Guests has one “To review” card; the row badge still says when someone isn’t on the list.',
    ],
  },
  {
    id: '2026-12-05-timetable-notes-one-column',
    date: '2026-12-05',
    title: 'Timetable: notes on the activity, one column',
    roles: ['planner'],
    items: [
      'Adding someone to an activity’s People adds a line with their name to its Notes, and taking them out removes it. Vendor names in the notes are highlighted in each vendor’s colour.',
      'Notes now show inside the activity on the timetable.',
      'Vendors no longer get a column each: everything sits together next to the Wedding guests column.',
    ],
  },
  {
    id: '2026-12-05-vendors-list-detail',
    date: '2026-12-05',
    title: 'Vendors: list and details',
    roles: ['planner'],
    items: ['The Vendors page is now a slim list with the chosen vendor’s details beside it, so you can click down the list without leaving the page. A small dot marks vendors with no contact details yet.'],
  },
  {
    id: '2026-12-05-rename-rooms',
    date: '2026-12-05',
    title: 'Rename your rooms',
    roles: ['venue'],
    items: ['Pick a room and press Rename to change its name. Planners see the new name everywhere, including the floor plan.'],
  },
  {
    id: '2026-12-05-home-two-columns',
    date: '2026-12-05',
    title: 'Home in two columns',
    roles: ['planner'],
    items: ['Home now lists your weddings on the left, by wedding date, with Needs attention and Upcoming payments on the right.'],
  },
  {
    id: '2026-12-05-vendor-project-sidebar',
    date: '2026-12-05',
    title: 'A sidebar on each project',
    roles: ['rental'],
    items: [
      'Projects you are on now have a bar on the left (Overview, Floor plan, Materials, Timetable, Documents), also in the floor plan, so every part is one click away.',
      'The Overview shows where things stand: items on the plans, requests waiting for you, the timetable and shared documents.',
    ],
  },
  {
    id: '2026-12-05-floor-plan-toolbar',
    date: '2026-12-05',
    title: 'A tidier floor plan bar',
    roles: ['planner'],
    items: [
      'The floor plan\'s top bar no longer repeats the menu and the way back to the project: use the bar on the left, as on every other project page.',
      'On a tablet or a smaller screen the tools show as icons (hold the pointer over one to see its name) and the areas scroll sideways, so nothing overlaps.',
    ],
  },
  {
    id: '2026-12-05-planner-new-look',
    date: '2026-12-05',
    title: 'A fresher look',
    roles: ['planner'],
    items: ['Titles in your planner area use a new serif, and buttons, fields and cards have slimmer, less rounded corners.'],
  },
  {
    id: '2026-12-04-tour-retired',
    date: '2026-12-04',
    title: 'Guided tour retired',
    roles: ['planner'],
    items: ['The guided tour has left Settings. Getting started on Home now shows new planners around; reopen it from Settings if you hid it.'],
  },
  {
    id: '2026-12-04-project-links',
    date: '2026-12-04',
    title: 'Links on each wedding',
    roles: ['planner'],
    items: [
      'The Overview of each project has a Links list for websites (the couple\'s wedding page, a gallery, a supplier portal…). Tick "Needs a password?" to save the password with it; it is shown only when you press Show or Copy.',
      'Links are private to the planners on the project. Press the eye to share one with the couple: they see it, and its password, on their home page.',
    ],
  },
  {
    id: '2026-12-04-project-links-couple',
    date: '2026-12-04',
    title: 'Links from your planner',
    roles: ['client'],
    items: ['Websites your planner shares with you now appear under Links on your home page, with the password where one is needed.'],
  },
  {
    id: '2026-12-04-planner-small-changes',
    date: '2026-12-04',
    title: 'Smaller changes',
    roles: ['planner'],
    items: [
      'A new wedding now opens on its Overview instead of the floor plan.',
      'The floor plan no longer asks whether an area is seated or standing. It starts as seated (standing for an area used only for the Welcome); change it with the selector in the toolbar.',
      'Getting started sits at the top of Home, which is also My projects. A step stays ticked once done, even if you later remove the guests or the project.',
      'Small "i" tips explain the busier parts: Needs attention, payments, the editor panels, budget, documents, timetable, tasks and Settings.',
    ],
  },
  {
    id: '2026-12-04-vendor-stock-reservations',
    date: '2026-12-04',
    title: 'Your stock, reservations and what is free',
    roles: ['rental'],
    items: [
      'Every vendor now has a Stock page: your products with prices, purchases and sales. Rental companies open on Furniture, vendors on Stock.',
      'Reservations: set items aside for a wedding or an outside client between two dates. After the event, Mark as used turns them into sales with the quantity really used.',
      'Availability: pick dates and see, for each item, how many you have, how many are reserved and how many are free, and who holds them.',
      'On a furniture request you can set the delivery and pickup dates, so the items count as taken for those whole days.',
      'In Settings, answer "Furniture to rent?" to show or hide the Furniture page, and add your website.',
    ],
  },
  {
    id: '2026-12-04-team-stock-reservations',
    date: '2026-12-04',
    title: 'Reserve stock for a date',
    roles: ['planner'],
    items: [
      'Team stock has two new tabs. Reservations sets items aside for a wedding or an outside client between two dates; Mark as used turns them into sales afterwards. Availability shows what is free on any dates.',
      'Vendors in your list can have a website.',
      'If your login is also a vendor, the planner side only shows your team\'s own weddings. Weddings you were added to as a vendor are on the vendor side.',
    ],
  },
  {
    id: '2026-12-04-area-uses',
    date: '2026-12-04',
    title: 'Choose an area for each moment',
    roles: ['planner'],
    items: [
      'The first time you open the floor plan of a new project, you see the venue\'s areas with a photo, how many guests each holds seated and standing, and whether it is indoors or outdoors. Pick which area hosts the Ceremony, Dinner, Lunch and Welcome. You can leave any of them blank.',
      'The area tabs show what each area is used for. Change it any time with Areas in the toolbar.',
      'An area used only for the Welcome counts standing guests against its capacity; the others count seats.',
      'The floor plan now reopens on the area you were last on.',
    ],
  },
  {
    id: '2026-12-04-area-photos',
    date: '2026-12-04',
    title: 'A photo for each area',
    roles: ['venue'],
    items: ['Add a photo to each area. Planners see it when they choose which area hosts each part of the wedding.'],
  },
  {
    id: '2026-12-04-planner-reorganized',
    date: '2026-12-04',
    title: 'A simpler planner area',
    roles: ['planner'],
    items: [
      'Every project page, including the floor plan, now has a sidebar with all its sections: Overview, Floor plan, Guests, RSVP page, Timetable, Vendors, Money, Tasks and Inspo. Any section is one click from any other. Fold it to icons with the button at its top; hover an icon to see its name.',
      'Home and My projects are now one page: the year\'s weddings on top, then Needs attention and the next payments side by side (See more opens the full list), then your projects. An overdue payment can be marked paid right from Needs attention.',
      'The RSVP page is laid out like the guest page itself: pick a part on the left (cover, answer form, day by day, hotels…) to edit it on the right, and move parts up or down there.',
      'Vendors is a searchable list of cards by category. Each vendor\'s page lets you edit their contact details, upload a PDF or image, and add them to a wedding.',
      'The top bar has a project switcher (recent weddings first) and Search (Ctrl+K) for weddings, guests and vendors. Settings, your team and sign out are in the round menu on the right.',
      'Vendors on a project, their requests, proposals and documents are together under Vendors. Payments and Budget are together under Money. Run-down and Live day are views of the Timetable.',
      'Export PDF is at the top of every project page. Names, dates, assignees, the couple\'s login and Delete are in Project settings.',
      'My team is now part of Settings, and everyone in the team can look vendors up.',
    ],
  },
  {
    id: '2026-12-03-getting-started',
    date: '2026-12-03',
    title: 'Getting started',
    roles: ['planner', 'rental', 'venue'],
    items: [
      'Your home page now shows a short "Getting started" list of first steps. Each step opens the right page and ticks itself off once it is done.',
      'Fold it to one line, or hide it. Planners can bring it back from Settings.',
    ],
  },
  {
    id: '2026-12-03-getting-started-couple',
    date: '2026-12-03',
    title: 'Getting started',
    roles: ['client'],
    items: ['Your home page now has a short "Getting started" list: a first look round your guest list, seating, the day, inspiration and payments.'],
  },
  {
    id: '2026-12-02-tour-sample-timetable',
    date: '2026-12-02',
    title: "Fix: the tour's example timetable",
    roles: ['planner'],
    items: ['The example project from the guided tour now comes with its sample wedding-day timetable again.'],
  },
  {
    id: '2026-12-02-timetable-people-picker',
    date: '2026-12-02',
    title: 'Timetable: a shorter people list',
    roles: ['planner'],
    items: [
      'When adding people to an activity, the list now shows only your vendors, the Bride and Groom, and your team. Type a name to find any other guest.',
      'Guests marked as Bride or Groom are labelled "Bride" or "Groom" in the activity instead of "Guest".',
    ],
  },
  {
    id: '2026-12-02-payments-transport-charge',
    date: '2026-12-02',
    title: 'Payments: add a transport charge',
    roles: ['planner'],
    items: [
      'Choose "Add transport charge" in a payment\'s menu to add a new payment under the same vendor. You only enter the amount and due date; "For" is set to "Transport" and can still be edited.',
    ],
  },
  {
    id: '2026-12-03-vendor-library',
    date: '2026-12-03',
    title: 'A Vendors page for your whole team',
    roles: ['planner'],
    items: [
      'New Vendors page (Managers and Leads): all your vendors by category, with how many weddings each has worked on. Open one to see its contact details, its saved documents and the projects it is on.',
      'In a project\'s Contracts & other documents, choose "Link to Vendor" in a document\'s menu to save it to that vendor, for example Payment Details or a Dossier.',
      'Create a new vendor from the Vendors page. The Vendor field in Payments and Contracts & other documents is now a dropdown of your vendors that you can still type a new name into.',
      'From the vendor\'s page, add saved documents to the projects you choose, or switch on "Auto upload to new projects" so they land in every new project the vendor is added to. Auto-added documents stay hidden from the couple until you show them.',
    ],
  },
  {
    id: '2026-12-02-payments-split-for-tabs',
    date: '2026-12-02',
    title: 'Payments: your own "For" list, split payments, and separate tabs',
    roles: ['planner'],
    items: [
      'The "For" field of a payment is now a dropdown you can also type in. Type something new and choose "Add to my list" to keep it for next time. The list is your own, not shared with your team.',
      'Split a payment into several: choose "Split payment" in a payment\'s menu, or tick "Split into several payments" when adding a new one. Each part has its own amount and due date, and the parts must add up to the original amount.',
      'Payments and Contracts & other documents are now two tabs. Files attached to a payment also appear under their vendor in Contracts & other documents.',
      'The vendor category "Planning" is now "Planner & Designer".',
    ],
  },
  {
    id: '2026-12-02-guest-staff-hotel-couple',
    date: '2026-12-02',
    title: 'Staff in the guest list, hotel suggestions, and Bride / Groom',
    roles: ['planner'],
    items: [
      'New "Staff" tab in the Guest List: add the people your vendors bring, grouped by vendor, with their dietary needs. They are included in the Diet count and the headcount for the caterer.',
      'If a partner, parent or kid already has a hotel booked, the guest\'s Hotel section now suggests the same stay. Accept it or deny it; a denied suggestion does not come back.',
      'Guests can now be marked Bride or Groom, next to VIP. Two in total per project (so both can be Bride, or both Groom); once they are taken, the options stop showing for other guests.',
    ],
  },
  {
    id: '2026-12-02-inspo-board',
    date: '2026-12-02',
    title: 'A new Inspo Board for each wedding',
    roles: ['planner'],
    items: [
      'Every project has an Inspo Board: add many pictures at once (JPG, PNG or WebP, up to 10 MB each) and see them as a gallery. Click one to see it large.',
      'The couple has an Inspo tab in their own area and can add pictures too. They see all the pictures and can delete only their own. Planners not assigned to a public project can view the board but not change it.',
    ],
  },
  {
    id: '2026-12-02-timetable-activities',
    date: '2026-12-02',
    title: 'Timetable activities with people and their own times',
    roles: ['planner', 'rental'],
    items: [
      'Timetable blocks are now activities. Open one and add the vendors, guests (the Bride and Groom, say) and members of your own team who take part, as many as you like.',
      'Each person is there for the "Full activity" or has their own start and end time inside it.',
      'The Run-down list shows one entry per activity, with everyone in it and their times. It is separate from "Show on the guests’ schedule": people in an activity are never shown on the RSVP page.',
    ],
  },
  {
    id: '2026-12-02-home-my-projects-hub',
    date: '2026-12-02',
    title: 'A new Home, a clearer My projects, and a calmer project page',
    roles: ['planner'],
    items: [
      'Signing in (or clicking the Venuria logo) now opens Home: a 12-month line of your weddings, what needs attention, your projects and the payments calendar.',
      '"My projects" has its own page with four numbers on top (tap the ⓘ to see what each counts), a card per project with a countdown and RSVP progress, and, for Leads and Managers, a "Whole team" switch.',
      'Each project page now leads with the days to go and a short list of what needs attention. Venue Areas, Vendors and Requests, Couple access and Project Specific Orders are tidy rows that open when you click them. "Team Tasks" is now "Project Tasks".',
    ],
  },
  {
    id: '2026-12-02-pdf-redesign',
    date: '2026-12-02',
    title: 'A redesigned PDF',
    roles: ['planner'],
    items: [
      'The PDF has a new, lighter look: serif titles, thin lines and soft cards. Your team\'s fonts, colours, sizes and logo settings still apply.',
      'The cover now shows the guest schedule from Live Day.',
      'Table close-ups show each guest next to their numbered seat, with their short diet and Child or Baby. They also show the table setting and the table note.',
      'VIPs & speeches show the table and seat number. The guest list has A–Z dividers.',
    ],
  },
  {
    id: '2026-12-01-tasks-updated-status',
    date: '2026-12-01',
    title: 'Tasks: "Updated" replaces "In progress"',
    roles: ['planner'],
    items: [
      'When someone other than the person assigned writes an update on a task, the task moves to "Updated" by itself, from any status (a note on a Done task reopens it). Your own updates on your own tasks don\'t change the status.',
      'Tasks that were "In progress" are now "Updated".',
    ],
  },
  {
    id: '2026-12-01-big-screens-team-stock',
    date: '2026-12-01',
    title: 'Bigger screens, and "Team stock"',
    roles: ['planner', 'rental', 'venue', 'admin'],
    items: [
      'On large monitors (for example 1440p) pages, text, side panels and pop-ups are larger and use more of the screen.',
      'The 2D map now opens filling the whole canvas, and fits again when a side panel opens or closes, until you zoom or move it yourself.',
      '"My stock" is now called "Team stock".',
    ],
  },
  {
    id: '2026-12-01-tour-refresh',
    date: '2026-12-01',
    title: 'Guided tour: updated, and it shows you how',
    roles: ['planner'],
    items: [
      'The tour now covers Couple access, Team Tasks, the RSVP page on the day and Live Day, and lists every card on the project hub. It is shorter: 14 steps.',
      'On the practice project the tour places a table and adds a guest by itself, with a pointer you can follow, so you see exactly how it is done.',
    ],
  },
  {
    id: '2026-12-01-couple-notices',
    date: '2026-12-01',
    title: 'See what the couple changed',
    roles: ['planner'],
    items: [
      'When you open the Guests page, the guests the couple added, removed or changed since you last looked pop up; when you open the 2D editor, the seats they changed do. "Got it" hides them until the couple changes something again.',
      'The room map in the couple\'s seating page and in the guests\' "Find your seat" now shows the chairs around each table, so everyone can see which way the tables face.',
    ],
  },
  {
    id: '2026-12-01-task-reminders',
    date: '2026-12-01',
    title: 'Tasks: due dates and reminders',
    roles: ['planner'],
    items: [
      'A task can have a "due by" date (optional) and always shows when and by whom it was created.',
      'When you sign in, My projects tells you how many tasks were assigned to you, got a new update, or are due; the bell lists them until you open the task (or, for due tasks, until it is done).',
      'Managers and Leads are told when a task belongs to someone who left the team or whose account was deleted, so they can give it to someone else.',
    ],
  },
  {
    id: '2026-12-01-couple-access',
    date: '2026-12-01',
    title: 'Couple access: a login for the couple',
    roles: ['planner'],
    items: [
      'On the project hub, "Couple access" creates one joint login for the couple, for that project only, with a username you choose (e.g. ChloeLuke210527). You get a link to send them; they set their own password there. The same card gives a new link if they forget it, or removes their access.',
      'The couple sees the 2D plan and seats guests (they cannot move tables or chairs), adds and removes guests before the RSVP goes out (not someone who has already answered) and ticks who they sent the link to. They read the timetable (times, titles and vendor names only) and the budget.',
      'In Payments & documents, tick "Couple sees it" on a payment or document to show it to them (of a document with versions, they see the latest shared one). They can upload proof of a payment: you get a bell notification and mark it paid once the vendor confirms.',
      'Their changes appear in the project activity as "Couple (username)". Deleting the project removes their login.',
    ],
  },
  {
    id: '2026-12-01-diet-count',
    date: '2026-12-01',
    title: 'Diet count for the caterer',
    roles: ['planner'],
    items: [
      'New "Diet count" page (button on the Guests page): click "Count diets" and the AI reads every guest\'s dietary answer into short labels (Vegetarian, Gluten-free, Nut allergy…) and counts them. "Copy for the caterer" copies the list.',
      'It only runs when you click, and only reads answers that are new or changed since the last count. Only the answers are sent, never guest names.',
      'Check each guest in the table: the guest\'s answer, the AI reading and your correction. Counts use your correction, and a guest who changes their answer after you checked it is highlighted again.',
    ],
  },
  {
    id: '2026-12-01-tasks',
    date: '2026-12-01',
    title: 'Tasks for your team',
    roles: ['planner'],
    items: [
      'Each project has a Tasks page (new tile on the project hub), and "My tasks" in the menu shows everything assigned to you across projects.',
      'A task is always assigned to one person. Members see and create only their own tasks; Managers and Leads see every task and can assign them to anyone.',
      'Tag a task with a vendor and with categories from your team list, and group the board by status, category or vendor. Statuses: New, In progress, Waiting on vendor, Waiting on couple, Done.',
      'Updates on a task are kept with who wrote them and when, and cannot be edited or deleted afterwards.',
    ],
  },
  {
    id: '2026-12-01-budget',
    date: '2026-12-01',
    title: 'Budget page and vendor categories',
    roles: ['planner'],
    items: [
      'New Budget page on the project hub: set the couple\'s total budget and see Paid, Planned (not paid yet) and Remaining, worked out from Payments every time you open it. Remaining is only a reference; nothing is blocked if payments go over.',
      'A chart and table show where the money goes by vendor category.',
      'Your team has one category list (Venue, Catering, Hotels, Music & DJ…), which you can rename, add to or trim on the Budget page. Give each vendor a category in Timetable → Vendors, or straight from the Budget page.',
      'Every payment\'s vendor now comes from your vendor list. If you type a name that is not on it, you add it as a new vendor (with its category) or pick the vendor it is. Older payments with an unlisted vendor show "Not in vendor list · fix".',
    ],
  },
  {
    id: '2026-12-01-seat-finder-labels',
    date: '2026-12-01',
    title: '"Find your seat": table labels',
    roles: ['planner'],
    items: [
      'Guests looking for their seat see the table\'s label (for example "Olivo"); a table without a label still shows as "Table 8". The room map beside it always shows table numbers.',
      'If two tables share a label, guests see the number as well, like "Familia (8)", and the editor warns you when you type a label another table in the room already has.',
    ],
  },
  {
    id: '2026-12-01-rsvp-day-of',
    date: '2026-12-01',
    title: 'The RSVP link on the day: live schedule, "Find your seat" and a live page for you',
    roles: ['planner'],
    items: [
      'On the wedding day (or every event day, your choice in the RSVP settings under "On the day") the RSVP link shows that day instead of the form, even after "Answer by": the schedule, that day\'s day-by-day info and the venue map.',
      'Tick which Timetable items guests see and, if you like, give them a guest-only title. As each item ends it is crossed out and the next one is highlighted, with a short animation.',
      '"Find your seat": guests type their name and see their table, their seat and who sits with them, plus where the table is in the room. It opens at the time you set and shows "check back at …" before that.',
      'New Live day page (on the project hub), made for your phone: move times from any item on ("Dinner +20 min"), mark the running item as finished now, undo, and move or swap guests between seats. Guests, vendors and the run-down get the new times within about a minute; the Timetable plan itself is never changed.',
      'Each timetable day now needs a date, and each venue has a time zone, so "now" is always the venue\'s time, never the guest\'s phone.',
      'Timetable: tick "Wedding guests" on a block to show it to guests. Each day is laid out in columns (guests first, then one per vendor, then "No vendor"); drag a column header to reorder. Tick "+1 Next day" for something after midnight, like a bus at 00:30, to keep it on the wedding day.',
      'The RSVP setup is now split into tabs (Answers, Page, On the day), and Save only appears when something changed.',
    ],
  },
  {
    id: '2026-12-01-rsvp-companions',
    date: '2026-12-01',
    title: 'RSVP: "Who\'s coming with you?" replaces the plus-one',
    roles: ['planner'],
    items: [
      'Guests can now answer for their partner, their children or anyone else in the same form. Each person gets their own answer and shows as "Partner of…", "Kid of…" or "Guest of…" in the guest list.',
      'Every answer is kept: the latest one is the current one, and a guest\'s history shows who entered each answer. You are only asked to review what matters: a person who matched nobody on the list, a change of attendance, removed dietary information, or an edit of yours replaced by the guest.',
      'In the RSVP link settings you choose whether guests may answer for others on the list, whether they may add people who are not on it, which age groups are asked for children (baby, child, teen) and a short note about who may come.',
      'New age group "Teen" (13–18). New "Reject" for people the couple does not want, and a Links section to fix links by hand.',
      'If a guest types a name that is too short or matches several people, they pick theirs from a list. Saved dietary information is shown to an adult who confirms their own name; it is never shown for children.',
    ],
  },
  {
    id: '2026-11-29-project-assignment',
    date: '2026-11-29',
    title: 'My projects now follow who is assigned',
    roles: ['planner'],
    items: [
      '"Mine" lists the projects you are assigned to. Every other project you can see is under "Team projects".',
      'Public projects are visible to everyone on your team. Private projects are visible only to the people assigned to them, and to the team manager.',
      'A new project assigns its creator automatically, and a project always keeps at least one person assigned.',
      'Leads still edit Public projects, but no longer see other people’s Private ones.',
    ],
  },
  {
    id: '2026-11-28-vendor-requests',
    date: '2026-11-28',
    title: 'Vendor requests: send pictures and PDFs, and see all files in one place',
    roles: ['planner', 'rental'],
    items: [
      'The project card "Vendors on this project" is now "Vendors and requests". Under each vendor you describe what you need as a request, and there is a link to open its files, proposals and notes.',
      'You can also attach pictures or PDFs while creating a request, from the project card.',
      'Inside each request in Payments → Contracts & other documents, planners can now attach pictures or PDFs for the vendor. They are shared with that vendor automatically.',
      'The files you send and the files the vendor sends now appear together inside the request, with Accept / Request changes, new versions and notes. Vendors also get a "Send a file in this request" button in each request.',
    ],
  },
  {
    id: '2026-11-28-vendor-ai',
    date: '2026-11-28',
    title: 'Read with AI for vendors, and payments from vendor documents',
    roles: ['planner', 'rental'],
    items: [
      'When a vendor sends a PDF, "Read with AI" suggests the document name and type from the PDF. The vendor box shows the company name and cannot be changed. The vendor checks the suggestions before sending.',
      'On a PDF a vendor sent (proposal, contract draft or invoice), planners get "Add payments from this document (AI)". It opens the same review window as "Add payment from PDF", with the vendor already filled in. Nothing is saved until you press Save, and the vendor\'s own file is never touched.',
      'Vendors can now remove a file they uploaded but have not sent yet. Once sent, it can only be replaced by a new version.',
    ],
  },
  {
    id: '2026-11-28-vendor-documents',
    date: '2026-11-28',
    title: 'Vendors can now send documents and reply in notes',
    roles: ['planner', 'rental'],
    items: [
      'Vendors added to a project get a new "Documents and notes" page. They see their own request threads, the notes chat, and only the files you tagged to them and ticked "Share with this vendor". They never see other vendors, private files, guests or payments.',
      'Vendors can send proposals, contract drafts, invoices and other files, write notes, and send a new version of their own document. The older versions stay viewable. They cannot delete anything.',
      'Your bell has a new group, "Vendor documents and replies". A vendor document stays there until you open it or answer it (Accept or Request changes). New vendor notes stay until you open that thread.',
      'Vendors get their own bell for your notes, your decisions and files you share. Threads where it is the other side\'s turn are shaded on both sides.',
    ],
  },
  {
    id: '2026-11-28-vendor-threads',
    date: '2026-11-28',
    title: 'Request threads, vendor notes and tagged documents',
    roles: ['planner'],
    items: [
      'On a project, under each vendor in "Vendors on this project", you can now open a thread per topic (for example "Flowers"), with an optional quantity. This replaces the one-line requests from the previous update, which had not been used yet.',
      'In Payments → Contracts & other documents, threads show with a collapsible notes chat. Threads where the vendor wrote last, or has a proposal waiting, are shaded.',
      'When you upload a document you can tag it to a vendor on the project (or type a name), link it to a thread and tick "Share with this vendor". Unticked files stay private to your team. New versions keep the tag and the older versions stay viewable.',
      'Proposals and contract drafts uploaded by a vendor get Accept and Request changes, each with an optional note for the vendor.',
      'Vendors cannot see threads, notes or documents yet. That part comes in the next update.',
    ],
  },
  {
    id: '2026-11-28-rsvp-readable-link',
    date: '2026-11-28',
    title: 'RSVP link: shorter and readable',
    roles: ['planner'],
    items: [
      'New RSVP links now look like venuria.app/rsvp/chloe-luke-21-05-2027-k7m2q9xd: the couple\'s names, the wedding date and a short random code, instead of 64 random characters. Guests can see it is the right wedding.',
      'The random code at the end is what keeps the link private, so a link made only from names and date is never used. Anyone who knows the names and the date still cannot guess the page.',
      'Links you already sent keep working. A project gets a short link when its RSVP page is set up for the first time, or when you press "Create new link", which switches the old link off.',
    ],
  },
  {
    id: '2026-11-28-rsvp-wide-layout',
    date: '2026-11-28',
    title: 'RSVP page: wider on big screens, sized to its content',
    roles: ['planner'],
    items: [
      'The guest RSVP page now uses about 90% of the width on tablets and computers, and the full width on phones (without rounded corners or side margins).',
      'Each block is only as wide as what it holds: the welcome note, the answer form and a short schedule stay in a centred column, while a long day-by-day programme, several photos or hotels, and the map spread out. The more entries, photos or hotels, the more room they take.',
    ],
  },
  {
    id: '2026-11-28-rsvp-big-day',
    date: '2026-11-28',
    title: 'RSVP page: "The big day" section with the schedule and the map',
    roles: ['planner'],
    items: [
      'The wedding-day schedule and the venue map button now sit together in one section, "The big day". You can change its title (for example "Saturday" or "The ceremony"); guests see it in their own language.',
      'The dress code card is gone from the page, since it already shows as a label on the day-by-day entries. The venue map link is now set in the same section as the schedule.',
    ],
  },
  {
    id: '2026-11-28-rsvp-day-by-day',
    date: '2026-11-28',
    title: 'RSVP page: a day-by-day programme and a wedding-day schedule',
    roles: ['planner'],
    items: [
      'The details block of the RSVP page is now a "Day by day" programme. Add an entry for each moment of the weekend with its day, time frame, title, place, a short description and a label (for example the dress code). Guests see them ordered by day and time.',
      'The wedding-day schedule is now its own section, with its own switch and its own place in the section order. Pages that already had a schedule keep showing it.',
      'Text you wrote before translations existed is translated as soon as you open the RSVP page content, and there is a "Translate now" button. Guests who switch language then see your text in that language too.',
    ],
  },
  {
    id: '2026-11-28-rsvp-translations',
    date: '2026-11-28',
    title: 'RSVP page: your text now changes language too',
    roles: ['planner'],
    items: [
      'When a guest switches the language on the RSVP page, the text you wrote switches too: the welcome note, schedule, dress code, area text, photo captions, and hotel descriptions and booking notes.',
      'The translations (Spanish, English, French) are made automatically when you save. Write in any of them. Names and addresses stay as you wrote them. Open Preview page and switch the language to check the result.',
      'If a translation cannot be made, you see a note and guests see your original text in every language until you save again.',
      'Smaller fix: a bit more space between the Guest RSVP link panel and the Add a guest row.',
    ],
  },
  {
    id: '2026-11-28-rsvp-map',
    date: '2026-11-28',
    title: 'RSVP page: an optional map of the venue and hotels',
    roles: ['planner'],
    items: [
      'You can now show a map on the guests\' RSVP page with the venue and your recommended hotels. It is off by default: switch it on under Map in the RSVP page content.',
      'Nothing to pin by hand: each place is found from its Google Maps link or, if there is none, from its address. Hotels have a new optional Google Maps link field, and the venue can have an optional address.',
      'Guests tap a hotel on the map (or "Show on map" in its card) to see its details, the straight-line distance from the venue, and buttons to open it in Google Maps or visit its website, each in a new tab.',
      'If a place cannot be found, you see a note next to it and it is simply left off the map.',
    ],
  },
  {
    id: '2026-11-28-table-closeups',
    date: '2026-11-28',
    title: 'PDF export: table close-ups, plus smaller fixes',
    roles: ['planner'],
    items: [
      'The PDF export has a new "Table close-ups" section: each table zoomed in with its chairs numbered and the guest sitting in each one, four tables per page. The full room plan is still included.',
      'The summary now says how many items the venue can really cover and shows "Not covered yet" for the rest, instead of counting the venue as unlimited.',
      'The timetable materials list now shows the items you requested from linked vendors, with their confirmation status.',
      'Project lists read "Created by: Name (You)" and "Assigned to: …", and the age and RSVP dropdowns in the guest list show proper labels again.',
      'The footer text option was removed from the export look settings.',
    ],
  },
  {
    id: '2026-11-28-item-requests-planner',
    date: '2026-11-28',
    title: 'Items you rent from a vendor are now requests the vendor answers',
    roles: ['planner'],
    items: [
      'When you choose how many chairs, tables or plates to rent from a vendor, it becomes a request. The vendor accepts it, accepts only part of the quantity, or declines.',
      'The project summary shows the answer next to each vendor: waiting, confirmed (or confirmed N of M), or declined. Pending and confirmed quantities both count as booked, so the same items are not promised twice on one date.',
      'Asking a vendor for items also tags it on the project and adds it to your timetable vendor list.',
    ],
  },
  {
    id: '2026-11-28-item-requests-vendor',
    date: '2026-11-28',
    title: 'Requests: answer what planners ask you for',
    roles: ['rental'],
    items: [
      'The new Requests page lists what planners ask you for, with the project, the date and how many you still have free that day. Accept all, accept part, or decline.',
      'Inside a project, the Materials page shows what was requested from you and your answer.',
    ],
  },
  {
    id: '2026-11-28-vendor-in-timetable-fix',
    date: '2026-11-28',
    title: 'Vendors you add now always appear in the timetable vendor list',
    roles: ['planner'],
    items: [
      'Fixed: a vendor added to a project could be missing from the timetable and run-down vendor list. The list is now filled in from the project\'s own team.',
    ],
  },
  {
    id: '2026-11-28-editor-back-and-settings',
    date: '2026-11-28',
    title: 'Back to the project hub from the 2D editor',
    roles: ['planner'],
    items: [
      'The 2D editor toolbar has a "← Project" link that takes you straight back to the project hub.',
      'If your login also manages a vendor company, its contact details (contact person, phone, email, Instagram accounts) are in your Settings page.',
    ],
  },
  {
    id: '2026-11-28-item-sources',
    date: '2026-11-28',
    title: 'Choose where each item is rented from',
    roles: ['planner'],
    items: [
      'In the project summary you now pick how many of each item (chairs, tables, plates…) to rent from each vendor. Whatever you don\'t rent comes from the venue.',
      'Each vendor shows how many are still free on your event date, after what it has already promised to other events on that same date.',
    ],
  },
  {
    id: '2026-11-28-map-fit-and-instagrams',
    date: '2026-11-28',
    title: 'The 2D map opens fitted to the screen; several Instagram accounts',
    roles: ['planner', 'rental'],
    items: [
      'The 2D map now opens zoomed out so the whole room is centred on screen. The zoom percentage button fits it again.',
      'Vendors can list several Instagram accounts in Settings and mark one as the main company account.',
    ],
  },
  {
    id: '2026-11-28-vendor-contacts-planner',
    date: '2026-11-28',
    title: 'Vendors you add appear in your timetable with their contact details',
    roles: ['planner'],
    items: [
      'A vendor you add to a project now appears in your vendor list, ready to tag on timetable blocks. Their contact details are filled in from what the vendor entered in their own Settings, and update automatically when they change them.',
      'Vendors who don\'t have a Venuria account are still added the same way as before, with "+ New vendor".',
    ],
  },
  {
    id: '2026-11-28-vendor-contacts-vendor',
    date: '2026-11-28',
    title: 'Settings: your contact details',
    roles: ['rental'],
    items: [
      'The new Settings page holds your contact person, phone, email and Instagram. Planners who add you to a project see them automatically in their timetable and run-down, and they stay up to date when you change them.',
    ],
  },
  {
    id: '2026-11-28-vendors-on-projects-planner',
    date: '2026-11-28',
    title: 'Add vendors to a project',
    roles: ['planner'],
    items: [
      'On a project page, "Vendors on this project" lets you add the vendors who are helping on that event. An added vendor can look at the materials, the 2D map, the timetable and the run-down, read-only. They never see guests, payments or documents.',
      'Remove a vendor at any time and their access ends straight away.',
      'If you are also a vendor yourself, a "Vendor projects" link in this menu shows the projects you have been added to.',
    ],
  },
  {
    id: '2026-11-28-vendors-on-projects-vendor',
    date: '2026-11-28',
    title: 'See the projects you are working on',
    roles: ['rental'],
    items: [
      'When a planner adds you to a project, it appears under "Projects you’re on" (a "Vendor projects" link in the planner menu, or on your Vendor page). You can look at its materials, the 2D map, the timetable and the run-down, read-only.',
    ],
  },
  {
    id: '2026-11-28-3d-hidden-shorter-tour',
    date: '2026-11-28',
    title: '3D view hidden for now; shorter tour',
    roles: ['planner'],
    items: [
      '"View in 3D" has been removed from the editor while the feature is finished. It will come back later.',
      'The guided tour is shorter (17 steps instead of 29), and the practice project now includes an example timetable and run-down so you can see how they look.',
    ],
  },
  {
    id: '2026-11-28-last-page-and-practice-project',
    date: '2026-11-28',
    title: '"Last project" remembers the page; tour gets a practice project',
    roles: ['planner'],
    items: [
      '"Last project" in the menu now takes you back to the page you were last on in that project (editor, guests, payments, timetable, run-down or summary), not just the project overview.',
      'The guided tour (Settings → Tutorial) now includes the editor. A planner with no projects gets a practice project, "Alex & Sam (sample)", to place a table and add guests in. Planners who already have projects only get explanations: the tour never changes real work.',
    ],
  },
  {
    id: '2026-11-28-guided-tour',
    date: '2026-11-28',
    title: 'Guided tour for planners',
    roles: ['planner'],
    items: [
      'A step-by-step tour now walks through the main pages: projects, the editor, guests and RSVP, payments, timetable, stock, team and settings. Start it any time from Settings → Tutorial.',
    ],
  },
  {
    id: '2026-11-28-stronger-passwords',
    date: '2026-11-28',
    title: 'Stronger passwords',
    items: [
      'New and changed passwords need at least 8 characters, with one upper-case letter, one number and one special character (for example ! @ # $ % &). Your current password keeps working.',
      'Forgot your password? Ask your Venuria admin for a temporary one, then change it in Settings.',
    ],
  },
  {
    id: '2026-11-28-new-projects-public',
    date: '2026-11-28',
    title: 'New projects are visible to your team',
    roles: ['planner'],
    items: [
      'New projects now start as Public: everyone on your team can open them to look, while only the creator, the people assigned, and leads and managers can edit. Use "Public — make private" on a project to restrict it.',
    ],
  },
  {
    id: '2026-11-27-auto-arrange-dining-only',
    date: '2026-11-27',
    title: 'Auto-Arrange only offers dining tables',
    roles: ['planner'],
    items: [
      'Cocktail tables and tall tables no longer appear in Auto-Arrange — it lays out the dinner seating, so only dining tables can be picked.',
    ],
  },
  {
    id: '2026-11-27-auto-arrange-even-spread',
    date: '2026-11-27',
    title: 'Auto-Arrange spreads tables evenly',
    roles: ['planner'],
    items: [
      'Tables are now spread evenly across the free floor instead of being bunched around the middle of the room.',
      'With "Balance around Sweetheart Table" on, the tables are placed in mirrored pairs on either side of the line through the Sweetheart Table, an odd one out sitting on the line itself.',
    ],
  },
  {
    id: '2026-11-27-auto-arrange-flexible',
    date: '2026-11-27',
    title: 'Auto-Arrange no longer needs the seats to match your guest list',
    roles: ['planner'],
    items: [
      'Pick any mix of tables and press Arrange — fewer or more seats than guests is fine. The seat count still shows how you compare, as a hint only.',
      'Every table is placed with its maximum chairs, so you can then remove the ones you do not need.',
      'Click a chair or table and press Delete (Backspace on a Mac) to remove it. Removing a chair leaves the rest of the table as it was.',
      'Clicking an empty part of the floor plan now deselects again.',
    ],
  },
  {
    id: '2026-11-27-rotation-and-seating',
    date: '2026-11-27',
    title: 'Editor: rotation and seating in one place',
    roles: ['planner'],
    items: [
      'The Placement box is now "Rotation and seating". Rotate a table or item to any of 8 angles, including the diagonals (45°, 135°, 225°, 315°).',
      'Chair sides, adding chairs and mirror drag now sit in the same box, right under the rotation buttons.',
      'The X / Y position boxes are gone — drag items on the plan to place them.',
    ],
  },
  {
    id: '2026-11-27-editor-pan-select',
    date: '2026-11-27',
    title: 'Editor: easier to move around on a trackpad',
    roles: ['planner'],
    items: [
      'Drag on an empty part of the floor plan to move around it — no right-click needed.',
      'To select several tables or chairs, hold Ctrl (or ⌘ / Shift) and drag a box around them.',
      'Pinch or scroll to zoom.',
    ],
  },
  {
    id: '2026-11-27-stock-tiles',
    date: '2026-11-27',
    title: 'My stock: clearer numbers',
    roles: ['planner', 'rental'],
    items: [
      'The top of My stock now shows what your stock cost you (at average cost), the profit on everything sold so far, products running low, and how many reusable items are out with clients.',
      'Every product shows its own average cost, selling price, margin and how many you have sold.',
    ],
  },
  {
    id: '2026-11-27-vendor-account',
    date: '2026-11-27',
    title: 'Planner and Vendor on one login',
    roles: ['planner', 'rental'],
    items: [
      'If you are a planner and also run a vendor business (rentable tables and chairs, products you sell), your account can now do both. Use the Planner ⇄ Vendor switch at the top to move between them, with the same email and password.',
      'On the Vendor side you manage what you can rent out and see your stock of products, which is the same stock as My stock on the planner side: a sale logged on one shows on the other.',
      'Other planners can find your rentable tables and chairs when they plan. Your products and prices stay private to your team.',
    ],
  },
  {
    id: '2026-11-27-projects-assignees-payments',
    date: '2026-11-27',
    title: 'Assign several people, and see every payment',
    roles: ['planner', 'admin'],
    items: [
      'A project can now be assigned to as many teammates as you like. Leads and Managers set this under Edit on My projects, and can filter the whole list by teammate.',
      'My projects now shows every payment, paid and pending, as a calendar (the default) or a list. It covers the projects you created or are assigned to; Leads and Managers see the whole team.',
      'New projects start as Private. A Public project can be opened by any teammate, but if you are not assigned to it you can look at it without changing anything, and Payments & documents stay hidden.',
    ],
  },
  {
    id: '2026-11-27-export-look-and-logo',
    date: '2026-11-27',
    title: 'Your own look and logo on exports',
    roles: ['planner', 'admin'],
    items: [
      'Managers can now style the team’s exported PDFs in Settings: font (seven to choose from), title and text size, accent colour, spacing and the footer text, with a live preview built from one of your real projects.',
      'Upload your logo once and it is printed on every page of the PDF, at the bottom left or centre and in the size you choose. The floor plan JPG gets it too. Venuria’s own mark is always printed at the bottom right.',
      'Everyone on the team’s exports use the saved look automatically.',
    ],
  },
  {
    id: '2026-11-26-plan-export-jpg',
    date: '2026-11-26',
    title: 'Floor plan export is now a JPG',
    roles: ['planner', 'admin'],
    items: [
      'The editor’s “Export” button now downloads the room as a JPG with a white background, instead of a PNG. JPGs are smaller and open anywhere.',
    ],
  },
  {
    id: '2026-11-26-stock-avg-cost-member-privacy',
    date: '2026-11-26',
    title: 'My Stock: average cost, and prices hidden from Members',
    roles: ['planner', 'admin'],
    items: [
      'A product’s cost is now an average (“Avg cost”): every purchase blends its price into the cost, weighted by quantity. Buying 10 at €1.10 and then 30 at €0.80 gives €0.875.',
      'New products ask for the selling price when you create them; you can still change it later.',
      'Members no longer see costs, selling prices, margins or profit anywhere in My Stock, and the Purchases tab is for managers and leads only. A Member’s sale is priced automatically.',
    ],
  },
  {
    id: '2026-11-26-guest-multi-select',
    date: '2026-11-26',
    title: 'Select and delete several guests at once',
    roles: ['planner', 'admin'],
    items: [
      'On the guest list details page, tick guests with the new checkboxes, or use the box at the top of the table to tick everyone shown.',
      'A bar appears with “Delete selected…”. It asks you to confirm first, and asks you to type DELETE if you are removing every guest in the project.',
    ],
  },
  {
    id: '2026-11-21-table-settings-summary',
    date: '2026-11-21',
    title: 'Plates, glasses and candles in the summary',
    roles: ['planner', 'admin'],
    items: [
      'The project summary now counts what your table settings need — plates, cutlery, glasses, candles, flowers — alongside tables and chairs, and shows what is short against the venue and rental companies’ stock.',
      'Items that come from table settings are marked “on tables”.',
    ],
  },
  {
    id: '2026-11-21-table-settings-on-plan',
    date: '2026-11-21',
    title: 'Table settings now show on the floor plan',
    roles: ['planner', 'admin'],
    items: [
      'Plates, cutlery and glasses are drawn at each chair, and candles, vases and runners down the middle of the table. Zoom in to see the detail.',
      'The properties panel is tidier: sections you can fold away, +/− buttons for quantities and items grouped by type.',
    ],
  },
  {
    id: '2026-11-21-table-settings',
    date: '2026-11-21',
    title: 'Table settings: plates, glasses, candles and flowers',
    roles: ['planner', 'admin'],
    items: [
      'Select a table and use the new Table setting section to choose what goes on it: plates, cutlery, glasses, candles, flowers.',
      'Save your usual combinations as templates, shared with your whole team, and apply one to a single table or to every table in the room. Sweetheart, cocktail and tall tables are set one by one.',
      'After applying, you can change any table on its own without affecting the others. Items for each seat are counted by the chairs at that table.',
    ],
  },
  {
    id: '2026-11-21-rsvp-data-controller',
    date: '2026-11-21',
    title: 'Your company name and contact on the RSVP page',
    roles: ['planner', 'admin'],
    items: [
      'In Settings → Team the manager can now add the company name and a contact email. Guests see them next to the consent box on the RSVP page, as the party responsible for their data and the address for requests to see or delete it.',
      'Without a company name, the team name is shown. The RSVP settings remind you while no contact email is set.',
    ],
  },
  {
    id: '2026-11-21-project-names-and-delete',
    date: '2026-11-21',
    title: 'Couple names, deleting projects, and RSVP settings',
    roles: ['planner', 'admin'],
    items: [
      'Projects are now titled by the couple\'s names. Add or change them from the project list or the project page; projects without names still show the venue.',
      'You can delete a project from its page (at the bottom). It is permanent, and only the planner who created it, or a manager or lead, can do it.',
      'In the RSVP settings you can choose the language the page opens in, and move the sections (details, answer form, area, hotels) up or down.',
      'In the planner, the top bar of the editor now starts with the Venuria menu, and "Guest mode" is called "Seating plan".',
    ],
  },
  {
    id: '2026-11-21-rsvp-wedding-look',
    date: '2026-11-21',
    title: 'A more wedding-like RSVP page',
    roles: ['planner', 'admin'],
    items: [
      'The guest RSVP page is now photo-led: your cover photo fills the top with the names over it, followed by a welcome note, the schedule, your questions, the area and hotels.',
      'The names at the top come from the project\'s couple\'s names. Without them, the venue name is shown instead.',
      'The welcome note now sits under the names, so you no longer need to type the names into it.',
    ],
  },
  {
    id: '2026-11-21-fresh-look',
    date: '2026-11-21',
    title: 'A fresh, softer look',
    items: [
      'Venuria has a new look: warm ivory backgrounds, soft rounded corners, a dusty mauve accent and an elegant serif for page titles.',
      'The top bar now has the Venuria logo and works on phones: the links move to their own row that you can swipe.',
      'Buttons, selected tabs and highlights all use the new accent colour. Nothing has moved or been renamed.',
    ],
  },
  {
    id: '2026-11-21-notification-bell',
    date: '2026-11-21',
    title: 'Notification bell',
    roles: ['planner', 'admin'],
    items: [
      'A bell in the top bar now shows what needs your attention. No emails are sent.',
      'RSVPs: guests who answered through the link and were not on your list (or who came as a plus-one) are listed per wedding until you mark them as reviewed.',
      'Payments: from 7 days before the due date, every unpaid payment appears in the bell, and it keeps appearing every day, also after the due date, until you mark it as paid. The red number comes back once a day, and clears when you open the bell.',
    ],
  },
  {
    id: '2026-11-21-rsvp-page-content',
    date: '2026-11-21',
    title: 'Make the RSVP page your own',
    roles: ['planner', 'admin'],
    items: [
      'The guest RSVP page can now have a cover photo, a schedule, a dress code and a map link.',
      'Add a "Getting there & the area" section with your own text and up to 6 photos with captions, and list up to 8 recommended hotels with address, website, a booking note, a short description and a photo.',
      'Every section can be switched off without losing what you typed, and sections with nothing in them are not shown. Use "Preview the page" to see exactly what guests see, even before you switch the link on.',
    ],
  },
  {
    id: '2026-11-20-rsvp-link',
    date: '2026-11-20',
    title: 'Guest RSVP link',
    roles: ['planner', 'admin'],
    items: [
      'Each project now has one RSVP link you can send to all your guests. Open the guest list and look for "Guest RSVP link" at the top to switch it on, set a last day to answer, add a welcome text and copy the link.',
      'Guests type their name, we match it with your list, and they answer in Spanish, English or French: coming, not coming or maybe, plus dietary needs and an optional plus-one. Nobody needs an account.',
      'The guest list shows each answer, and you can filter by Attending, Declined, Maybe or Pending. Guests who are not on your list, and plus-ones, are added and marked "To review".',
      'The link only takes a guest\'s first answer. To change an answer, edit it in the guest\'s details. Guests who decline no longer count as needing a seat or towards room capacity.',
    ],
  },
  {
    id: '2026-11-20-capacity-vendors-reusable',
    date: '2026-11-20',
    title: 'Room capacity, payments with vendors, and reusable stock',
    roles: ['planner', 'admin'],
    items: [
      'Rooms now have their own capacity. The first time you open a room in a project you choose whether it is Seated or Standing there, and the toolbar shows how many seats (or guests) you are using against the venue\'s limit. Going over only shows a warning: you can continue after writing a note, and the note appears in the project\'s "what changed" summary.',
      'The project page shows each area\'s capacity next to what you have placed in it.',
      'Payments can now use your team\'s vendor list. Start typing a vendor name and pick it from the list; names that match a vendor are linked automatically, and anything else stays as typed text with a "not in vendor list" note.',
      'My Stock: mark a product as Reusable if it comes back after each wedding. A sale takes the items out; later, a manager or lead confirms how many came back, so losses are recorded and you can see what is out with clients.',
    ],
  },
  {
    id: '2026-11-20-venue-capacity',
    date: '2026-11-20',
    title: 'Set the capacity of each room',
    roles: ['venue'],
    items: [
      'In your room settings you can now enter how many people each room holds when set up seated and when standing. Planners see the matching limit in their projects and get a warning if they go over it.',
    ],
  },
  {
    id: '2026-11-16-timetable-rundown',
    date: '2026-11-16',
    title: 'Timetable and run-down list',
    roles: ['planner', 'admin'],
    items: [
      'New Timetable on the project page: an hourly calendar for each event day. Add a day for the wedding, the welcome party, the brunch, and switch between them with the tabs.',
      'Click an empty slot to add a block, drag a block up or down to shift it, drag its bottom edge to change its length, or click it to type exact times. Blocks can run past midnight, and overlapping blocks sit side by side.',
      'Tag each block with a vendor from your team\'s vendor list. Each vendor has a colour, contact details and Instagram handle, shared by everyone on your team.',
      'New Run-down list: the same schedule as a list for the day itself, with the vendor\'s contact details, the person in charge, notes and a materials list. Times come straight from the timetable, so you never type them twice.',
      'Choose per entry whether the vendor, their contact and their Instagram show, pick one vendor or several to list, and print it or save it as a PDF.',
      'Timetable changes show up in the \"what changed\" summary for your teammates.',
    ],
  },
  {
    id: '2026-11-16-stock-roles-seats-png',
    date: '2026-11-16',
    title: 'Stock permissions, seat reminders and PNG export',
    roles: ['planner', 'admin'],
    items: [
      'My Stock now follows team roles: managers and leads can do everything; members can see the stock, add orders and record items used on a wedding.',
      'Guests without a seat are now flagged "Needs a seat" on the guest list and on the project page. Babies are never flagged. If someone will not sit, dismiss the flag and say why; you can bring it back any time.',
      'In the editor\'s guest list, hover a guest and click "Edit details" to open their full details in a new tab.',
      'New Export PNG button in the editor toolbar downloads the current room as an image, just as drawn: tables, chairs, zones and labels, without the grid or selection handles.',
    ],
  },
  {
    id: '2026-11-16-guest-list-details',
    date: '2026-11-16',
    title: 'Guest list details',
    roles: ['planner', 'admin'],
    items: [
      'New Guest list details page on the project page: every guest in one table with their photo, family, dietary needs, seat and hotel. Search it, or filter to VIPs, speeches, dietary needs or guests without a seat.',
      'Click a guest to edit them: add a photo (resized on your device and kept private to your team), mark them as a VIP or as giving a speech, and write down allergies and dietary needs.',
      'Link families together: put parents and their children or babies in one family, then sort "families together" to see them side by side.',
      'Record where each guest sleeps night by night, with a range for several nights at once.',
      'Seats are shown here but still placed in the editor. Changes to guests appear in the "what changed" summary (hotel stays are not logged yet).',
    ],
  },
  {
    id: '2026-11-16-project-page-payments',
    date: '2026-11-16',
    title: 'Project page and payment tracker',
    roles: ['planner', 'admin'],
    items: [
      'Clicking a project in My projects now opens a project page first, with a card for each part of the project: the editor, the layout summary and payments.',
      'New Payments & documents page: add each payment with its vendor, amount and due date, mark it paid with the date it was paid, and see what is due, overdue or paid at a glance.',
      'Attach a PDF receipt to any payment, and keep draft contracts or other PDFs (up to 10 MB each) with the project. Files are private to your team.',
      'Switch the payments between a list and a month calendar: each payment sits on its due date, coloured by paid, overdue or due soon, and clicking a day shows that day\'s payments to edit.',
      'The "Last project" button in the top bar now opens the project page too.',
      'Payment changes show up in the "what changed" summary for your teammates (labels only, never amounts).',
    ],
  },
  {
    id: '2026-09-18-stock-tracking',
    date: '2026-09-18',
    title: 'My Stock — your own inventory',
    roles: ['planner', 'admin'],
    items: [
      'New My Stock page — a place for your own retail inventory (welcome bags, favours, personalized items) completely separate from the floor-plan catalog.',
      'Catalogue tab: add products with an emoji or photo, cost/sell price, low-stock alert, and optional "On Demand" for made-to-order items with no stock count.',
      'Purchases and Sales tabs log stock in and out and keep your stock counts up to date automatically. A sale can optionally be tagged to one of your weddings.',
      'Orders tab is one place for everything you\'ve ordered in, with a simple pending/received status.',
      'Shared with your whole team — everyone sees and can edit the same inventory, no separate copies.',
    ],
  },
  {
    id: '2026-09-18-project-sharing',
    date: '2026-09-18',
    title: 'Team projects, assignment and privacy',
    roles: ['planner', 'admin'],
    items: [
      'Projects are now shared with your team. Your dashboard shows Mine (created by or assigned to you) and Team projects (everything public from your colleagues).',
      'Managers and Leads can assign a project to a teammate from the row\'s Edit panel. Assigned projects show up under Mine for that person.',
      'Any project can be made private by its creator (or a Manager/Lead). Private projects are only seen by the creator, the assignee, and Managers/Leads.',
      'Opening a project someone else has worked on shows what changed since you last opened it.',
    ],
  },
  {
    id: '2026-09-18-team-invites',
    date: '2026-09-18',
    title: 'Invite colleagues to your team',
    roles: ['planner', 'admin'],
    items: [
      'Team managers can now create invite links from My team. Send the link to a colleague; they set up their own login and land straight in your team.',
      'Choose whether they join as a Member (sees public projects and their own) or a Lead (sees and assigns every project).',
      'Links are one-time and expire after 7 days. Pending links can be revoked from My team.',
      'Managers can change a teammate\'s role or remove them. Removing someone moves them to their own team — nothing of theirs is deleted.',
    ],
  },
  {
    id: '2026-09-18-teams-nav',
    date: '2026-09-18',
    title: 'Navigation, Settings and Teams',
    roles: ['planner', 'admin'],
    items: [
      'A navigation bar now sits on every planner screen: Last project, My projects, My team, Settings. In the editor, click ☰ Venuria for the same links.',
      'You now belong to a team. Solo planners are a team of one, so nothing changes day to day — but this is the foundation for working with colleagues, which is coming next.',
      'New Settings page: update your name, change your password, and (as team manager) rename the team and set its currency.',
      'New My team page showing who is on your team and their role.',
      'The login page has a "Remember me" box. Untick it and you\'ll be signed out when the browser closes.',
    ],
  },
  {
    id: '2026-09-18-event-dates',
    date: '2026-09-18',
    title: 'Event dates and due-by',
    roles: ['planner', 'admin'],
    items: [
      'Every new project now has an event date. Your dashboard sorts projects soonest-first with a countdown, and past events drop to the bottom.',
      'Each project also gets a "due by" date — the day the layout should be locked with the venue and rental companies. It defaults to two weeks before the event and you can change it.',
      'Edit either date from the dashboard with "Edit dates".',
    ],
  },
  {
    id: '2026-09-18-zones',
    date: '2026-09-18',
    title: 'Zone colour-coding',
    roles: ['planner', 'admin'],
    items: [
      'New 🎨 Zones button in the editor: paint named areas onto a room — Dance Floor, Bar, Ceremony, Buffet, Photo Booth, Stage/DJ, Lounge, or your own.',
      'Draw a rectangle by dragging, or a freeform shape by clicking corners and double-clicking to finish. Drag a zone to move it, drag its handles to reshape it.',
      'Zones show under your tables all the time; turn Zones on only when you want to edit them.',
      'Auto-Arrange now keeps tables out of every zone — draw the dance floor first and it will fill the rest of the room around it.',
      'The project summary lists every zone per room with its size.',
    ],
  },
  {
    id: '2026-09-18-auto-arrange',
    date: '2026-09-18',
    title: 'Auto-Arrange and the Sweetheart Table',
    roles: ['planner', 'admin'],
    items: [
      'New ✨ Auto-Arrange button in the editor toolbar: pick how many of each table you want and Venuria lays them out inside the room for you — clear of walls, obstacles and anything you\'ve already placed, with walking space between tables.',
      'The seat total has to match your guest list exactly before it will run, so you can\'t accidentally plan for the wrong number.',
      'New Sweetheart Table in the catalog — a two-seat table for the couple, with both chairs together on one side.',
      'Turn on "Balance around Sweetheart Table" to mirror your tables either side of it. An odd table sits on the centre line.',
      'Everything Auto-Arrange places is a normal table: move it, rotate it, change its chairs or delete it as usual.',
    ],
  },
]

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
 * entries newer than it (earlier in the array) are unseen. With no marker at
 * all (first ever visit, or an account that predates this feature) only the
 * latest entry is returned — dumping the whole backlog on someone is noise.
 */
export function unseenEntries(role: AuthRole, lastSeenId: string | null | undefined): ChangelogEntry[] {
  const visible = entriesForRole(role)
  if (!lastSeenId) return visible.slice(0, 1)
  const idx = visible.findIndex((e) => e.id === lastSeenId)
  // Marker points at an entry that's no longer visible (removed, or role
  // changed): treat as caught up rather than re-showing everything.
  if (idx === -1) return CHANGELOG.some((e) => e.id === lastSeenId) ? [] : visible.slice(0, 1)
  return visible.slice(0, idx)
}

/**
 * Pages where the "What's new" pop-up may open: only the signed-in app areas.
 * It must never appear on the login page, the invite page, the home redirect or
 * the guest RSVP pages — even when an old session is still stored in the browser
 * — so it is an allow-list, not a deny-list. Skipping does not mark anything as
 * seen, so the notes still show on the next signed-in page.
 */
// Not in the couple's area (/client): release notes are written for the team, not for couples.
const WHATS_NEW_PREFIXES = ['/planner', '/venue', '/rental', '/admin', '/editor']

export function whatsNewAllowedOn(pathname: string | null): boolean {
  if (!pathname) return false
  return WHATS_NEW_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'))
}
