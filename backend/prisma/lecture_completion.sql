-- Lectures have no End Date any more: an admin declares them completed.
ALTER TABLE "LectureSchedule" ADD COLUMN "completedAt" DATE;
ALTER TABLE "LectureSchedule" ALTER COLUMN "EndDate" DROP NOT NULL;

-- Lectures whose End Date had already passed are completed on that date,
-- except Ahmedabad's Govt Exam Guj and UPSC/GPSC Eng lectures, which are still running.
UPDATE "LectureSchedule" l
SET "completedAt" = l."EndDate"::date
FROM "Batch" b
JOIN "Course" c ON c.id = b."courseId"
JOIN "Branch" br ON br.id = c."branchId"
WHERE b.id = l."batchId"
  AND l."EndDate"::date < (now() AT TIME ZONE 'Asia/Kolkata')::date
  AND NOT (br.name = 'Ahmedabad' AND c.name IN ('Govt Exam Guj', 'UPSC/GPSC Eng'));
