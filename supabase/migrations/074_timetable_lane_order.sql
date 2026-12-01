-- 074: the order of the vendor columns on a project's timetable (team_vendors ids, left to right). The "Wedding guests"
-- column is always first and "No vendor" always last; vendors not listed follow in name order.
alter table public.projects add column if not exists timetable_lane_order uuid[] not null default '{}';
