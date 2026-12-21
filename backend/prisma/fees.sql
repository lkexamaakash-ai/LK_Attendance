-- Fees: a fee plan per enrollment (student + course) with installments (due dates) and the payments received.
-- Separate from the older fee tables, which were removed in student_courses_no_payments.sql.
CREATE TABLE "StudentFeePlan" (
  "id"             SERIAL PRIMARY KEY,
  "enrollmentId"   INTEGER NOT NULL UNIQUE REFERENCES "Enrollment"("id") ON DELETE CASCADE,
  "totalFee"       DOUBLE PRECISION NOT NULL CHECK ("totalFee" >= 0),
  "lastReminderAt" TIMESTAMP(3),
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL
);

CREATE TABLE "FeeInstallment" (
  "id"        SERIAL PRIMARY KEY,
  "planId"    INTEGER NOT NULL REFERENCES "StudentFeePlan"("id") ON DELETE CASCADE,
  "amount"    DOUBLE PRECISION NOT NULL CHECK ("amount" > 0),
  "dueDate"   DATE NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "FeeInstallment_planId_idx" ON "FeeInstallment"("planId");

CREATE TABLE "FeePayment" (
  "id"           SERIAL PRIMARY KEY,
  "planId"       INTEGER NOT NULL REFERENCES "StudentFeePlan"("id") ON DELETE CASCADE,
  "amount"       DOUBLE PRECISION NOT NULL CHECK ("amount" > 0),
  "paidOn"       DATE NOT NULL,
  "mode"         TEXT NOT NULL DEFAULT 'CASH',
  "note"         TEXT,
  "receivedById" INTEGER NOT NULL REFERENCES "User"("id"),
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "FeePayment_planId_idx" ON "FeePayment"("planId");
CREATE INDEX "FeePayment_paidOn_idx" ON "FeePayment"("paidOn");

ALTER TABLE "StudentFeePlan" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FeeInstallment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FeePayment" ENABLE ROW LEVEL SECURITY;
