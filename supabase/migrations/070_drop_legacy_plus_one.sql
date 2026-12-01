-- Cleanup after 069: the old plus-one write path and column are gone.
-- Plus-ones were converted to companion links in 069; rsvp_submit_v2 is the only write path now.

drop function public.rsvp_submit(text, uuid, text, text, text, text, text, boolean);
alter table public.guests drop constraint guests_plus_one_fk;
alter table public.guests drop constraint guests_plus_one_not_self;
alter table public.guests drop column plus_one_of;
