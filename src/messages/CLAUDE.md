# Translations and copy (`en.json`, `es.json`)

- Every user-facing string goes through next-intl, with the same key in `en.json` and `es.json`. `npm run check:messages` checks identical keys and ICU placeholders; keys must not contain dots.
- App UI locales: `en`, `es` (`src/i18n/config.ts`). French exists only on the guest RSVP page (its texts are in `src/lib/rsvp*`). Adding French to the app is a separate, large job.
- Slim copy: cut helper text rather than add it. Use the labels exactly as they appear in the app.

## Spanish terms (decided by Calum)
- Keep **Planner** / **Wedding Planner** in English (never "planificador").
- Keep **Venue** untranslated in the app ("el venue", "Responsable de venue"); the guest RSVP page keeps "lugar".
- **RSVP** = the feature; **confirmación** = the link and the answers.
- **Distribución automática** (Auto-Arrange); **Distribución de asientos** (Seating plan); the couple's tab is just **Mesas**.
- **asiento** = a person's seat; **silla** = the physical chair only; never "plaza".
- **inventario** = the thing; **existencias** = counts; never raw "stock".
- **Quitar** = take out of a list; **Eliminar** = delete for good ("se eliminará" / "se eliminan"); never "Borrar".
- **justificante de pago** = what the couple uploads; **recibo** only as the document type.
- Errors: "No se ha podido…", "No se ha encontrado…"; generic failure "Algo ha salido mal."
- Couple area uses **vosotros** (joint login); everyone else **tú**.
- Cocktail area use: "Cóctel". Timetable column "Team & vendors" = "Equipo y proveedores".

## What's new (release notes)
- Lives in `src/lib/changelog.ts` + `changelogEs.ts`; the rules are at the top of `changelog.ts`. Area labels: `WhatsNew.areas`.
- Write for users who weren't there, grouped by area. Leave out fixes, visual polish, renames and internals; same-day polish of a new thing = one entry describing the final version. EN + ES only. No `client` entries (couples never see it).
- Merged or removed ids go in `SEEN_REPLACED`.
