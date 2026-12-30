const express = require("express");
const router = express.Router();
const { prisma } = require("../../config/db");
const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");

// a branch admin may work only with batches of their own branch
const checkBatch = async (userId, batchId) => {
  const user = await prisma.user.findUnique({ where: { id: Number(userId) }, select: { role: true, branchId: true } });
  const batch = await prisma.batch.findUnique({ where: { id: batchId }, include: { course: true } });
  if (!batch) throw new Error("Batch not found");
  if (user?.role === "BRANCH_ADMIN" && user.branchId !== batch.course.branchId) {
    throw new Error("You can set up classes of your own branch only");
  }
  return user?.role;
};

router.use(protect, requireRole("SUPER_ADMIN", "BRANCH_ADMIN"));

// branch > course > batch in one call (a branch admin gets only their own branch)
router.get("/tree", async (req, res) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: Number(req.user.id) }, select: { role: true, branchId: true } });
    const data = await prisma.branch.findMany({
      where: user.role === "BRANCH_ADMIN" ? { id: user.branchId ?? -1 } : {},
      orderBy: { name: "asc" },
      include: { courses: { orderBy: { name: "asc" }, include: { batches: { orderBy: { name: "asc" } } } } },
    });
    res.json({ success: true, data });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// delete a subject that has no lectures (its faculty link goes with it)
router.delete("/subject/:id", requireRole("SUPER_ADMIN"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const subject = await prisma.subject.findUnique({ where: { id }, include: { lectureSchedules: { take: 1 } } });
    if (!subject) throw new Error("Subject not found");
    await checkBatch(req.user.id, subject.batchId);
    if (subject.lectureSchedules.length) throw new Error("Delete this subject's classes first");
    await prisma.$transaction([
      prisma.facultySubject.deleteMany({ where: { subjectId: id } }),
      prisma.subject.delete({ where: { id } }),
    ]);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// all classes of a batch (also used to copy them into another batch)
router.get("/:batchId", async (req, res) => {
  try {
    const batchId = Number(req.params.batchId);
    await checkBatch(req.user.id, batchId);
    const data = await prisma.lectureSchedule.findMany({
      where: { batchId },
      include: {
        subject: true,
        faculty: { select: { id: true, name: true } },
        attendance: { where: { status: "CONDUCTED" }, select: { id: true } },
      },
      orderBy: { startTime: "asc" },
    });
    const empty = await prisma.subject.findMany({ where: { batchId, lectureSchedules: { none: {} } } });
    data.sort((a, b) => Boolean(a.completedAt) - Boolean(b.completedAt)); // running first
    res.json({ success: true, data, empty });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// save subject + faculty + lecture schedule for many rows at once (all or nothing)
router.post("/", async (req, res) => {
  try {
    const batchId = Number(req.body.batchId);
    const rows = req.body.rows || [];
    const role = await checkBatch(req.user.id, batchId);
    if (!rows.length) throw new Error("Add at least one subject");

    const result = await prisma.$transaction(async (tx) => {
      let added = 0;
      const skipped = [];
      for (const row of rows) {
        const name = String(row.subject || "").trim();
        // the super admin can add just the subject; faculty is assigned later
        if (role === "SUPER_ADMIN" && name && !row.facultyId) {
          if (!(await tx.subject.findFirst({ where: { batchId, name: { equals: name, mode: "insensitive" } } }))) {
            await tx.subject.create({ data: { name, batchId } });
            added++;
          }
          continue;
        }
        const facultyId = Number(row.facultyId);
        const total = Number(row.total);
        const start = new Date(row.startTime);
        const end = new Date(row.endTime);
        if (!name || !facultyId || !(total > 0) || !(end > start)) {
          throw new Error(`Check the row "${name || "without subject"}"`);
        }
        const faculty = await tx.user.findFirst({ where: { id: facultyId, role: "FACULTY", isActive: true } });
        if (!faculty) throw new Error(`Choose an active faculty for ${name}`);

        let subject = await tx.subject.findFirst({ where: { batchId, name: { equals: name, mode: "insensitive" } } });
        if (!subject && role !== "SUPER_ADMIN") throw new Error("Only the super admin can add a subject");
        subject = subject || (await tx.subject.create({ data: { name, batchId } }));

        // a running class is never doubled; faculty is changed with "Change Faculty"
        if (await tx.lectureSchedule.findFirst({ where: { batchId, subjectId: subject.id, completedAt: null } })) {
          skipped.push(name);
          continue;
        }
        await tx.facultySubject.upsert({
          where: { facultyId_subjectId: { facultyId, subjectId: subject.id } },
          update: {},
          create: { facultyId, subjectId: subject.id },
        });
        await tx.lectureSchedule.create({
          data: { facultyId, subjectId: subject.id, batchId, StartDate: new Date(row.startDate), startTime: start, endTime: end, TotalScheduled: total },
        });
        added++;
      }
      return { added, skipped };
    }, { timeout: 30000 });

    res.status(201).json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
