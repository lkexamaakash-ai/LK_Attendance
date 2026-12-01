-- Profile: photo, email, address, date of birth and date of joining for staff, faculty and admins
ALTER TABLE "User"
  ADD COLUMN "photoUrl" TEXT,
  ADD COLUMN "email" TEXT,
  ADD COLUMN "address" TEXT,
  ADD COLUMN "dateOfBirth" DATE,
  ADD COLUMN "joiningDate" DATE;
