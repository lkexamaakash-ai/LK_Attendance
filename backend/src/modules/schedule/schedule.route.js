const express = require("express");
const router = express.Router();
const { prisma } = require("../../config/db");
const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");

const DAY = 24 * 60 * 60 * 1000;
const TRAVEL_MIN = 60; // warn when two branches are closer than this

const toDate = (s) => {
  const d = new Date(`${s}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new Error("The date is not valid");
  return d;
};
const toTime = (s) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s || "")) throw new Error("The time is not valid");
  return new Date(`1970-01-01T${s}:00.000Z`);
};
const ymd = (d) => d.toISOString().slice(0, 10);
const hhmm = (d) => d.toISOString().slice(11, 16);

const include = {
  lecture: {
    include: {
      subject: { select: { name: true } },
      faculty: { select: { id: true, name: true } },
      batch: { select: { name: true, course: { select: { name: true, branchId: true, branch: { select: { name: true } } } } } },
    },
  },
};

const shape = (r) => ({
  id: r.id,
  date: ymd(r.date),
  startTime: hhmm(r.startTime),
  endTime: hhmm(r.endTime),
  lectureId: r.lectureId,
  facultyId: r.lecture.facultyId,
  faculty: r.lecture.faculty.name,
  subject: r.lecture.subject.name,
  batch: r.lecture.batch.name,
  course: r.lecture.batch.course.name,
  branch: r.lecture.batch.course.branch.name,
});

// adds or moves one slot. The same faculty can never have two overlapping slots on a date.
const saveSlot = async ({ id, lectureId, date, startTime, endTime, userId }) => {
  const day = toDate(date);
  const start = toTime(startTime);
  const end = toTime(endTime);
  if (end <= start) throw new Error("End time must be after start time");

  return prisma.$transaction(async (tx) => {
    const lecture = await tx.lectureSchedule.findUnique({
      where: { id: Number(lectureId) || 0 },
      include: { batch: { select: { course: { select: { branchId: true } } } } },
    });
    if (!lecture) throw new Error("Choose a class");
    if (lecture.completedAt && date > ymd(lecture.completedAt)) {
      throw new Error(`This class is not running on ${date}`);
    }
    // two admins saving for one faculty at the same moment wait for each other
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lecture.facultyId})`;

    const others = await tx.facultyDaySchedule.findMany({
      where: { date: day, lecture: { facultyId: lecture.facultyId }, ...(id ? { id: { not: id } } : {}) },
      include,
    });
    const clash = others.find((o) => o.startTime < end && o.endTime > start);
    if (clash) {
      const c = shape(clash);
      throw new Error(`${date}: ${c.faculty} already has ${c.subject} at ${c.branch}, ${c.startTime}-${c.endTime}`);
    }
    const warnings = others
      .filter((o) => o.lecture.batch.course.branchId !== lecture.batch.course.branchId)
      .filter((o) => Math.max(o.startTime - end, start - o.endTime) < TRAVEL_MIN * 60000)
      .map((o) => `${date}: less than ${TRAVEL_MIN} minutes between this and the ${hhmm(o.startTime)} class at ${o.lecture.batch.course.branch.name}`);

    const data = { date: day, startTime: start, endTime: end, lectureId: lecture.id, facultyId: lecture.facultyId };
    if (id) await tx.facultyDaySchedule.update({ where: { id }, data });
    else await tx.facultyDaySchedule.create({ data: { ...data, createdById: Number(userId) } });
    return warnings;
  });
};

const handle = (fn) => async (req, res) => {
  try {
    res.json({ success: true, ...(await fn(req)) });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

router.use(protect);

// the logged-in faculty's lectures of one date
router.get("/my", requireRole("FACULTY"), handle(async (req) => {
  const rows = await prisma.facultyDaySchedule.findMany({
    where: { date: toDate(req.query.date), lecture: { facultyId: Number(req.user.id) } },
    include,
    orderBy: { startTime: "asc" },
  });
  return { data: rows.map(shape) };
}));

router.use(requireRole("SUPER_ADMIN", "BRANCH_ADMIN"));

// one week of slots, and the running classes that can be scheduled
router.get("/", handle(async (req) => {
  const from = toDate(req.query.from);
  const rows = await prisma.facultyDaySchedule.findMany({
    where: { date: { gte: from, lt: new Date(from.getTime() + 7 * DAY) } },
    include,
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });
  const classes = await prisma.lectureSchedule.findMany({
    where: { completedAt: null },
    include: include.lecture.include,
  });
  const done = await prisma.lectureAttendance.findMany({
    where: { date: { gte: from, lt: new Date(from.getTime() + 7 * DAY) } },
    select: { lectureId: true, date: true, status: true, plannedStart: true, plannedEnd: true, actualStartTime: true, actualEndTime: true },
  });
  // a slot is marked when an attendance of that class and date covers its time
  const markedAs = (slot) => {
    const at = (t) => new Date(`${slot.date}T${t}:00+05:30`);
    return done.find((a) => a.lectureId === slot.lectureId && ymd(a.date) === slot.date &&
      (a.plannedStart || a.actualStartTime) < at(slot.endTime) && (a.plannedEnd || a.actualEndTime) > at(slot.startTime))?.status || null;
  };
  return {
    data: rows.map(shape).map((r) => ({ ...r, marked: markedAs(r) })),
    classes: classes.map((l) => ({
      id: l.id,
      facultyId: l.facultyId,
      faculty: l.faculty.name,
      batch: l.batch.name,
      label: `${l.subject.name} · ${l.batch.name} · ${l.batch.course.name} · ${l.batch.course.branch.name}`,
    })),
  };
}));

// one class on one or more dates
router.post("/", handle(async (req) => {
  const { lectureId, startTime, endTime, dates } = req.body;
  if (!Array.isArray(dates) || !dates.length || dates.length > 7) throw new Error("Choose the day");
  let added = 0;
  const errors = [];
  const warnings = [];
  for (const date of dates) {
    try {
      warnings.push(...(await saveSlot({ lectureId, date, startTime, endTime, userId: req.user.id })));
      added++;
    } catch (err) {
      errors.push(err.message);
    }
  }
  return { added, errors, warnings };
}));

// copy the previous week into the week starting at `from`; clashing slots are skipped
router.post("/copy-week", handle(async (req) => {
  const from = toDate(req.body.from);
  const facultyId = Number(req.body.facultyId);
  const rows = await prisma.facultyDaySchedule.findMany({
    where: {
      date: { gte: new Date(from.getTime() - 7 * DAY), lt: from },
      ...(facultyId ? { lecture: { facultyId } } : {}),
    },
  });
  let added = 0;
  const errors = [];
  const warnings = [];
  for (const r of rows) {
    try {
      warnings.push(...(await saveSlot({
        lectureId: r.lectureId,
        date: ymd(new Date(r.date.getTime() + 7 * DAY)),
        startTime: hhmm(r.startTime),
        endTime: hhmm(r.endTime),
        userId: req.user.id,
      })));
      added++;
    } catch (err) {
      errors.push(err.message);
    }
  }
  return { added, errors, warnings };
}));

router.put("/:id", handle(async (req) => {
  const warnings = await saveSlot({ ...req.body, id: Number(req.params.id), userId: req.user.id });
  return { added: 1, errors: [], warnings };
}));

router.delete("/:id", handle(async (req) => {
  await prisma.facultyDaySchedule.delete({ where: { id: Number(req.params.id) } });
  return {};
}));

module.exports = router;
