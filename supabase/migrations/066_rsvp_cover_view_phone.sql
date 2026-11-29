-- Optional separate cover framing for phones (see 065). All four NULL = phones use the computer framing.
alter table public.project_rsvp
  add column if not exists cover_m_zoom     real,
  add column if not exists cover_m_x        real,
  add column if not exists cover_m_y        real,
  add column if not exists cover_m_rotation real;

alter table public.project_rsvp drop constraint if exists project_rsvp_cover_m_range;
alter table public.project_rsvp add constraint project_rsvp_cover_m_range check (
  (cover_m_zoom is null and cover_m_x is null and cover_m_y is null and cover_m_rotation is null)
  or (cover_m_zoom between 1 and 3 and cover_m_x between 0 and 100 and cover_m_y between 0 and 100 and cover_m_rotation between -180 and 180)
);
