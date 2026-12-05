# Timetable, Run-down, Live Day

Code: `src/lib/timetable.ts`, `src/components/timetable/`, `src/lib/dayOf*.ts`.

## Timetable
- Two columns: **Wedding guests** and **Team & vendors** ("Equipo y proveedores"). Vendor column reorder was removed; `projects.timetable_lane_order` is unused but kept.
- Inner vendor bubbles (their own shorter times) are drawn inside the activity.
- Planner items may overlap. A "+1" option keeps after-midnight items on the wedding day. Day dates are required.
- Notes keep one "Name: " line per person of the activity (`syncNotesWithPeople`). Removing a person deletes their whole line, typed text included. Opening an older activity adds missing lines (saved only on Save).
- Vendor names typed in notes are highlighted in the vendor's team colour (`team_vendors.colour`), whole words only.
- Vendors assigned to a project appear in the vendor list with contact details filled in. Free-text vendors are still allowed.
- Blocks ticked "Wedding guests" feed the guest day-of schedule (`src/app/rsvp/CLAUDE.md`).

## Live Day (planner's phone view)
- Shift the time of a chosen item and everything after it, or cut time on the next item.
- Delays never move buses; a bus moves only when its own time changes. Vendors see the shifts too.
