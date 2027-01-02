-- a class can be marked more than once a day (regular + extra lecture)
alter table "LectureAttendance" add column if not exists "plannedStart" timestamp(3), add column if not exists "plannedEnd" timestamp(3);
drop index if exists "LectureAttendance_lectureId_date_key";
create unique index if not exists "LectureAttendance_lectureId_date_plannedStart_key" on "LectureAttendance" ("lectureId", date, "plannedStart");
