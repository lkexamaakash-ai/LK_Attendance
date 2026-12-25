-- Self-registration of students: shareable links, and the forms waiting for approval.
-- Run once in the Supabase SQL editor.
CREATE TABLE IF NOT EXISTS "RegistrationLink" (
  "id"          SERIAL PRIMARY KEY,
  "token"       TEXT NOT NULL UNIQUE,
  "courseId"    INTEGER NOT NULL REFERENCES "Course"("id") ON DELETE CASCADE,
  "isActive"    BOOLEAN NOT NULL DEFAULT TRUE,
  "createdById" INTEGER NOT NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "StudentRegistration" (
  "id"                SERIAL PRIMARY KEY,
  "linkId"            INTEGER NOT NULL REFERENCES "RegistrationLink"("id") ON DELETE CASCADE,
  "name"              TEXT NOT NULL,
  "phoneNumber"       TEXT NOT NULL,
  "parentPhoneNumber" TEXT,
  "email"             TEXT,
  "address"           TEXT,
  "status"            TEXT NOT NULL DEFAULT 'PENDING',
  "studentId"         INTEGER,
  "reviewedById"      INTEGER,
  "reviewedAt"        TIMESTAMP(3),
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "StudentRegistration_linkId_phoneNumber_key" ON "StudentRegistration"("linkId", "phoneNumber");

-- Only the backend may read these tables (not Supabase's public API).
ALTER TABLE "RegistrationLink" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "StudentRegistration" ENABLE ROW LEVEL SECURITY;
