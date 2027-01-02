CREATE TABLE IF NOT EXISTS "FacultyDaySchedule" (
  "id" SERIAL PRIMARY KEY,
  "date" date NOT NULL,
  "facultyId" integer NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "lectureId" integer NOT NULL REFERENCES "LectureSchedule"("id") ON DELETE CASCADE,
  "startTime" time NOT NULL,
  "endTime" time NOT NULL,
  "createdById" integer REFERENCES "User"("id") ON DELETE SET NULL,
  "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("endTime" > "startTime")
);
CREATE INDEX IF NOT EXISTS "FacultyDaySchedule_faculty_date_idx" ON "FacultyDaySchedule" ("facultyId", "date");
CREATE INDEX IF NOT EXISTS "FacultyDaySchedule_date_idx" ON "FacultyDaySchedule" ("date");
CREATE INDEX IF NOT EXISTS "FacultyDaySchedule_lecture_idx" ON "FacultyDaySchedule" ("lectureId");
ALTER TABLE "FacultyDaySchedule" ENABLE ROW LEVEL SECURITY;
