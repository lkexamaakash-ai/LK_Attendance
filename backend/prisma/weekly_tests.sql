-- Weekly tests: one test per course (optionally for one batch), one result row per student.
-- Also adds the parent's phone number to a student.
ALTER TABLE "Student" ADD COLUMN "parentPhoneNumber" TEXT;

CREATE TYPE "WeeklyTestStatus" AS ENUM ('PRESENT', 'ABSENT');

CREATE TABLE "WeeklyTest" (
  "id"          SERIAL PRIMARY KEY,
  "courseId"    INTEGER NOT NULL REFERENCES "Course"("id"),
  "batchId"     INTEGER REFERENCES "Batch"("id") ON DELETE SET NULL,
  "name"        TEXT NOT NULL,
  "testDate"    DATE NOT NULL,
  "maxMarks"    DOUBLE PRECISION NOT NULL CHECK ("maxMarks" > 0),
  "createdById" INTEGER NOT NULL REFERENCES "User"("id"),
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3) NOT NULL
);

CREATE INDEX "WeeklyTest_courseId_testDate_idx" ON "WeeklyTest"("courseId", "testDate");
CREATE INDEX "WeeklyTest_batchId_idx" ON "WeeklyTest"("batchId");

CREATE TABLE "WeeklyTestResult" (
  "id"               SERIAL PRIMARY KEY,
  "testId"           INTEGER NOT NULL REFERENCES "WeeklyTest"("id") ON DELETE CASCADE,
  "studentId"        INTEGER NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE,
  "status"           "WeeklyTestStatus" NOT NULL,
  "marks"            DOUBLE PRECISION,
  "remark"           TEXT,
  "studentMsgSentAt" TIMESTAMP(3),
  "parentMsgSentAt"  TIMESTAMP(3),
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"        TIMESTAMP(3) NOT NULL
);

CREATE UNIQUE INDEX "WeeklyTestResult_testId_studentId_key" ON "WeeklyTestResult"("testId", "studentId");
CREATE INDEX "WeeklyTestResult_studentId_idx" ON "WeeklyTestResult"("studentId");

ALTER TABLE "WeeklyTest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WeeklyTestResult" ENABLE ROW LEVEL SECURITY;
