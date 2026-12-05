# Venue managers (`/venue`)

- Venue managers own their venue's areas (rooms), floor plans, zones/obstacles, capacity and catalog.
- Area capacity is a people limit: seated (dinner, ceremony) vs standing (cocktail, dancing), set by the venue manager.
- Venue managers can rename areas (Rename by the room chips, Rooms tab). The page still says "room"/"sala"; renaming that copy to "area" was offered, not decided.
- An area can have a photo (`rooms.photo_url`, file in the `floor-plans` bucket) shown in the Plan Editor's area picker.
- Stock quantities are entered by managers in the UI. Never seed stock via SQL.
- Admin can edit only venues with no venue manager (`src/app/admin/CLAUDE.md`).
