-- 072: every timetable day needs a date. Apply only AFTER the day-of branch is merged (the older app creates undated days).
-- NOT VALID: days that already have no date keep working until someone edits them; the app asks for a date when they do.
alter table public.project_days drop constraint if exists project_days_date_required;
alter table public.project_days add constraint project_days_date_required check (day_date is not null) not valid;
