# Guests and RSVP answers

Used by the planner Guests page, the couple area and the RSVP page (`src/app/rsvp/CLAUDE.md` for the page itself).

## Guest list
- Tabs: Guests | RSVP setup | Diet count. Seats shown the way guests see them ("Table 8 · seat 3").
- Import (from the Guests page): names, VIP/speech, age group (adult/child/baby), dietary needs, notes. Families are linked only when the file states it.
- Links between guests: Companion, Parent, Partner, shown as "Partner of …", "Kid of …".

## Companions / +1
- The +1 feature is optional. Each guest answers for themselves; anyone may re-submit for others.
- Attendance is independent per person: no cascade on decline, no per-guest companion allowance.
- Name matching ignores accents and case. A unique shorter form auto-fills the listed name; several similar names show a list.
- Same exact name again = a new **version** of that guest; the latest shows, earlier ones are kept with "entered by …". A different name = a new row tagged "To review".
- The planner hides age options (Baby / Kid / Teen) in RSVP setup. The couple's age rule is free text, never enforced.
- Rejected companions are kept in a "rejected" state, not deleted.

## "To review" only for
- A new row with no name match; attendance changed between versions ("Attendance changed on <date>"); an extra-event answer changed (`event_changed`); dietary info removed; a planner edit replaced by a later version.

## Dietary prefill
- Typing a name and pressing Next prefills that guest's dietary text for editing. Always on, no planner switch. Children's rows excluded. Lookups logged for the admin only.

## Per-event answers
- See `src/app/rsvp/CLAUDE.md`. The main event drives seats and diet count; extra events are Yes/No.
