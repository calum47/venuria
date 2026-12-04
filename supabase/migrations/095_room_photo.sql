-- 095: a photo per venue area (rooms.photo_url).
-- Why: the first-visit area picker in the Plan Editor shows each area with a picture. Until now an area only had a
-- floor plan image. The file goes in the existing public `floor-plans` bucket under {venue_id}/{room_id}/, which the
-- Venue Manager can already write (migration 006); venue_manage_own_rooms already allows the row update.
-- null = no photo; the app then falls back to the floor plan image.

alter table public.rooms
  add column if not exists photo_url text check (photo_url is null or length(photo_url) <= 2000);
