# Guest RSVP page (`/rsvp/[token]`)

Public, no login. Logic in `src/lib/rsvp*.ts`, `dayOf*.ts`, `seatFinder.ts`. Guest-list rules (companions, versions, To review): `docs/guests.md`.

## Link and language
- One shared link per project: couple's names + date + short random code. Old links keep working. No Vercel login wall.
- Languages here: **es / en / fr**. The planner picks the default; `?lang=` forces one. Planner-written text is AI-translated when the guest switches language (couple-written text is not).
- Spanish on this page keeps "lugar" (not "venue").
- The planner's company name is shown as data controller; Venuria is the tool provider.

## Layout
- Fixed sections the planner switches on/off and reorders, one save model.
- "The big day" holds the schedule plus a map, no dress-code card. Day-by-day programme entries can end after midnight.
- Recommended hotels: optional Google Maps URL; positions are never pinned by hand.
- Width ~90% on large screens, 100% on phones; short text in a centred column.

## Events (per-event RSVP)
- `project_rsvp_days` (one `is_main`) + `guest_day_answers`. The main event's answer stays `guests.rsvp_status`; extra events are Yes/No, answered independently. Max 8 events.
- Guests only see events they're invited to (`guest_day_exclusions`: no row = invited; main can't be excluded). The form checks exclusions on name blur; the server drops answers for excluded events anyway.
- Separate from timetable days (`project_days`) and the day-by-day programme (`project_rsvp_events`).

## Day-of view (on event days)
- Replaces the RSVP form. RSVP setup chooses wedding day only or all event days.
- Schedule comes from Timetable blocks ticked "Wedding guests", with guest-facing titles from RSVP setup. Past items crossed out, next one highlighted.
- Guest items must not overlap, except **Transport** items (by vendor category): small side items, never the "Now" highlight.
- **Find your seat:** switch that unlocks at a set time ("check back at X" before). Shows table, tablemates and a map. No "search another name". Ceremony chairs never shown.
