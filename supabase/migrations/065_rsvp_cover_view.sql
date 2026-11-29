-- Cover photo framing on the public RSVP page: the planner can zoom, rotate and move the photo.
-- Non-destructive: the uploaded file is untouched, these four numbers say how it is framed.
--   cover_zoom      1 = fills the frame (the old behaviour), up to 3
--   cover_x/y       0..100, 50/50 = centred (like CSS object-position)
--   cover_rotation  degrees, -180..180
-- Defaults reproduce exactly what existing covers already look like.
alter table public.project_rsvp
  add column if not exists cover_zoom     real not null default 1,
  add column if not exists cover_x        real not null default 50,
  add column if not exists cover_y        real not null default 50,
  add column if not exists cover_rotation real not null default 0;

alter table public.project_rsvp drop constraint if exists project_rsvp_cover_view_range;
alter table public.project_rsvp add constraint project_rsvp_cover_view_range
  check (cover_zoom between 1 and 3 and cover_x between 0 and 100 and cover_y between 0 and 100 and cover_rotation between -180 and 180);
