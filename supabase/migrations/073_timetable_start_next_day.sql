-- 073: a timetable block may START after midnight on the same timetable day ("+1"), e.g. a bus at 00:30 on the wedding
-- day's timetable. start_min 1440–1799 = 00:00–05:59 the next day; end_min stays at most 1800 (06:00) and after the start.
alter table public.timetable_blocks drop constraint if exists timetable_blocks_start_min_check;
alter table public.timetable_blocks add constraint timetable_blocks_start_min_check check (start_min >= 0 and start_min <= 1799);
