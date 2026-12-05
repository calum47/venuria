# Couple area (`/client`)

- The couple's own area for their one project (migration 078): Home, Seating ("Mesas"), Guests, Timetable, Budget, Payments & Documents.
- Joint login: Spanish copy uses **"vosotros"** here (everyone else gets "tú").
- The planner controls per file what the couple sees (the "couple sees it" eye). Vendor links marked "Couples see it" show on couple Home.
- Couples upload a **justificante de pago** (payment proof); "recibo" is only a document type.
- The couple can rename RSVP events and leave a guest out of an extra event (`docs/guests.md`). Couple renames are not AI-translated (AI is planners-only).
- Couples never see the What's new pop-up: no `client` changelog entries.
- Shared data the couple may see is read via the service role on the server; never ship `admin.ts` to the browser.
