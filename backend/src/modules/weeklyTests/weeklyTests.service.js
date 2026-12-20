const { prisma } = require("../../config/db");
const { createAuditLog } = require("../../utils/auditLogger");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const STATUSES = ["PRESENT", "ABSENT"];

// ---------- helpers ----------
const toDate = (value, label = "date") => {
  if (!value) throw new HttpError(400, `${label} is required`);
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, `${label} is not valid (use YYYY-MM-DD)`);
  return d;
};

const num = (value, label) => {
  const n = Number(value);
  if (value === "" || value === null || value === undefined || !Number.isFinite(n)) {
    throw new HttpError(400, `${label} must be a number`);
  }
  return Math.round(n * 100) / 100;
};

// Super admin: everything. Branch admin: their own branch only. Nobody else.
const getActor = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: Number(userId) },
    select: { id: true, name: true, role: true, branchId: true, isActive: true },
  });
  if (!user || !user.isActive) throw new HttpError(401, "User not found or inactive");
  if (user.role !== "SUPER_ADMIN" && user.role !== "BRANCH_ADMIN") throw new HttpError(403, "Access Denied");
  if (user.role === "BRANCH_ADMIN" && !user.branchId) throw new HttpError(403, "No branch is assigned to you");
  return user;
};

const testInclude = {
  course: { select: { id: true, name: true, branchId: true, branch: { select: { id: true, name: true } } } },
  batch: { select: { id: true, name: true } },
};

const loadTest = async (actor, id) => {
  const test = await prisma.weeklyTest.findUnique({ where: { id: Number(id) }, include: testInclude });
  if (!test) throw new HttpError(404, "Test not found");
  if (actor.role === "BRANCH_ADMIN" && test.course.branchId !== actor.branchId) {
    throw new HttpError(403, "This test belongs to another branch");
  }
  return test;
};

const loadCourse = async (actor, courseId) => {
  const course = await prisma.course.findUnique({
    where: { id: Number(courseId) },
    select: { id: true, name: true, branchId: true, batches: { select: { id: true } } },
  });
  if (!course) throw new HttpError(404, "Course not found");
  if (actor.role === "BRANCH_ADMIN" && course.branchId !== actor.branchId) {
    throw new HttpError(403, "This course belongs to another branch");
  }
  return course;
};

const shapeTest = (t) => ({
  id: t.id,
  name: t.name,
  testDate: t.testDate,
  maxMarks: t.maxMarks,
  course: { id: t.course.id, name: t.course.name },
  branch: t.course.branch,
  batch: t.batch,
});

// average / highest of the students who were present and have marks
const statsOf = (results, maxMarks) => {
  const present = results.filter((r) => r.status === "PRESENT");
  const absent = results.filter((r) => r.status === "ABSENT").length;
  const scored = present.filter((r) => r.marks !== null && r.marks !== undefined).map((r) => r.marks);
  const sum = scored.reduce((a, b) => a + b, 0);
  return {
    present: present.length,
    absent,
    scored: scored.length,
    average: scored.length ? Math.round((sum / scored.length) * 100) / 100 : null,
    highest: scored.length ? Math.max(...scored) : null,
    lowest: scored.length ? Math.min(...scored) : null,
    maxMarks,
  };
};

// ---------- filters for the screens ----------
const filters = async (userId) => {
  const actor = await getActor(userId);
  const where = actor.role === "BRANCH_ADMIN" ? { branchId: actor.branchId } : {};
  const courses = await prisma.course.findMany({
    where,
    select: {
      id: true,
      name: true,
      branchId: true,
      branch: { select: { name: true } },
      batches: { select: { id: true, name: true }, orderBy: { name: "asc" } },
    },
    orderBy: [{ branchId: "asc" }, { name: "asc" }],
  });
  const branches = [];
  const seen = new Set();
  for (const c of courses) {
    if (!seen.has(c.branchId)) {
      seen.add(c.branchId);
      branches.push({ id: c.branchId, name: c.branch.name });
    }
  }
  return {
    branches,
    courses: courses.map((c) => ({ id: c.id, name: c.name, branchId: c.branchId, branchName: c.branch.name, batches: c.batches })),
  };
};

// ---------- list ----------
const list = async (userId, query) => {
  const actor = await getActor(userId);
  const courseWhere = {};
  if (actor.role === "BRANCH_ADMIN") courseWhere.branchId = actor.branchId;
  else if (query.branchId) courseWhere.branchId = Number(query.branchId);

  const where = { course: courseWhere };
  if (query.courseId) where.courseId = Number(query.courseId);
  if (query.batchId) where.batchId = Number(query.batchId);
  const dateFilter = {};
  if (query.from) dateFilter.gte = toDate(query.from, "from");
  if (query.to) dateFilter.lte = toDate(query.to, "to");
  if (Object.keys(dateFilter).length) where.testDate = dateFilter;

  const tests = await prisma.weeklyTest.findMany({
    where,
    include: { ...testInclude, results: { select: { status: true, marks: true } } },
    orderBy: [{ testDate: "desc" }, { id: "desc" }],
    take: 500,
  });

  const courseIds = [...new Set(tests.map((t) => t.courseId))];
  const enrolled = courseIds.length
    ? await prisma.enrollment.groupBy({ by: ["courseId"], where: { courseId: { in: courseIds } }, _count: { _all: true } })
    : [];
  const enrolledMap = Object.fromEntries(enrolled.map((e) => [e.courseId, e._count._all]));

  return tests.map((t) => ({
    ...shapeTest(t),
    studentCount: enrolledMap[t.courseId] || 0,
    ...statsOf(t.results, t.maxMarks),
  }));
};

// ---------- create / edit / delete ----------
const cleanName = (v) => {
  const name = String(v || "").trim();
  if (!name) throw new HttpError(400, "Test name is required (for example Week 3)");
  if (name.length > 80) throw new HttpError(400, "Test name is too long");
  return name;
};

const checkBatch = (course, batchId) => {
  if (batchId === undefined || batchId === null || batchId === "") return null;
  const id = Number(batchId);
  if (!course.batches.some((b) => b.id === id)) throw new HttpError(400, "This batch does not belong to the course");
  return id;
};

const create = async (userId, body) => {
  const actor = await getActor(userId);
  const course = await loadCourse(actor, body.courseId);
  const data = {
    courseId: course.id,
    batchId: checkBatch(course, body.batchId),
    name: cleanName(body.name),
    testDate: toDate(body.testDate, "Test date"),
    maxMarks: num(body.maxMarks, "Maximum marks"),
    createdById: actor.id,
  };
  if (data.maxMarks <= 0) throw new HttpError(400, "Maximum marks must be more than 0");

  const test = await prisma.weeklyTest.create({ data, include: testInclude });
  await createAuditLog({
    userId: actor.id,
    action: "CREATE",
    entity: "WeeklyTest",
    entityId: test.id,
    newData: { name: data.name, courseId: data.courseId, testDate: data.testDate, maxMarks: data.maxMarks },
    description: `${actor.name} created weekly test "${data.name}" for ${course.name}`,
  });
  return shapeTest(test);
};

const update = async (userId, id, body) => {
  const actor = await getActor(userId);
  const test = await loadTest(actor, id);
  const course = await loadCourse(actor, test.courseId);

  const data = {};
  if (body.name !== undefined) data.name = cleanName(body.name);
  if (body.testDate !== undefined) data.testDate = toDate(body.testDate, "Test date");
  if (body.batchId !== undefined) data.batchId = checkBatch(course, body.batchId);
  if (body.maxMarks !== undefined) {
    data.maxMarks = num(body.maxMarks, "Maximum marks");
    if (data.maxMarks <= 0) throw new HttpError(400, "Maximum marks must be more than 0");
    const over = await prisma.weeklyTestResult.count({ where: { testId: test.id, marks: { gt: data.maxMarks } } });
    if (over > 0) throw new HttpError(400, `${over} student(s) already have more marks than ${data.maxMarks}. Fix those marks first.`);
  }

  const saved = await prisma.weeklyTest.update({ where: { id: test.id }, data, include: testInclude });
  await createAuditLog({
    userId: actor.id,
    action: "UPDATE",
    entity: "WeeklyTest",
    entityId: test.id,
    oldData: { name: test.name, testDate: test.testDate, maxMarks: test.maxMarks, batchId: test.batchId },
    newData: data,
    description: `${actor.name} edited weekly test "${test.name}"`,
  });
  return shapeTest(saved);
};

const remove = async (userId, id) => {
  const actor = await getActor(userId);
  const test = await loadTest(actor, id);
  await prisma.weeklyTest.delete({ where: { id: test.id } });
  await createAuditLog({
    userId: actor.id,
    action: "DELETE",
    entity: "WeeklyTest",
    entityId: test.id,
    oldData: { name: test.name, courseId: test.courseId, testDate: test.testDate },
    description: `${actor.name} deleted weekly test "${test.name}" of ${test.course.name} with all its results`,
  });
  return { id: test.id };
};

// ---------- the marks sheet ----------
const enrolledStudents = async (courseId) => {
  const enrollments = await prisma.enrollment.findMany({
    where: { courseId },
    select: {
      studentId: true,
      student: { select: { id: true, parentPhoneNumber: true, user: { select: { name: true, phoneNumber: true, isActive: true } } } },
    },
  });
  const seen = new Set();
  const students = [];
  for (const e of enrollments) {
    if (seen.has(e.studentId)) continue;
    seen.add(e.studentId);
    students.push({
      id: e.student.id,
      name: e.student.user.name,
      phoneNumber: e.student.user.phoneNumber,
      parentPhoneNumber: e.student.parentPhoneNumber,
      isActive: e.student.user.isActive,
    });
  }
  students.sort((a, b) => a.name.localeCompare(b.name));
  return students;
};

const getSheet = async (userId, id) => {
  const actor = await getActor(userId);
  const test = await loadTest(actor, id);
  const students = await enrolledStudents(test.courseId);
  const results = await prisma.weeklyTestResult.findMany({ where: { testId: test.id } });
  const byStudent = new Map(results.map((r) => [r.studentId, r]));

  // rank among the present students who have marks (same marks, same rank)
  const scored = results.filter((r) => r.status === "PRESENT" && r.marks !== null).map((r) => r.marks);
  const rankOf = (marks) => 1 + scored.filter((m) => m > marks).length;

  return {
    test: shapeTest(test),
    stats: statsOf(results, test.maxMarks),
    students: students.map((s) => {
      const r = byStudent.get(s.id);
      return {
        ...s,
        saved: !!r,
        status: r ? r.status : null,
        marks: r ? r.marks : null,
        remark: r ? r.remark : null,
        rank: r && r.status === "PRESENT" && r.marks !== null ? rankOf(r.marks) : null,
        studentMsgSentAt: r ? r.studentMsgSentAt : null,
        parentMsgSentAt: r ? r.parentMsgSentAt : null,
      };
    }),
  };
};

const saveResults = async (userId, id, body) => {
  const actor = await getActor(userId);
  const test = await loadTest(actor, id);

  const records = Array.isArray(body.records) ? body.records : [];
  if (!records.length) throw new HttpError(400, "No students to save");

  const students = await enrolledStudents(test.courseId);
  const allowed = new Set(students.map((s) => s.id));
  const existing = await prisma.weeklyTestResult.findMany({ where: { testId: test.id } });
  const existingMap = new Map(existing.map((r) => [r.studentId, r]));

  const clean = [];
  const seen = new Set();
  for (const r of records) {
    const studentId = Number(r.studentId);
    if (!allowed.has(studentId)) throw new HttpError(400, "A student in the list is not enrolled in this course");
    if (seen.has(studentId)) throw new HttpError(400, "A student is listed twice");
    seen.add(studentId);
    if (!STATUSES.includes(r.status)) throw new HttpError(400, "Please mark every student Present or Absent");

    let marks = null;
    if (r.status === "PRESENT" && r.marks !== null && r.marks !== undefined && r.marks !== "") {
      marks = num(r.marks, "Marks");
      if (marks < 0) throw new HttpError(400, "Marks cannot be negative");
      if (marks > test.maxMarks) throw new HttpError(400, `Marks cannot be more than ${test.maxMarks}`);
    }
    const remark = r.remark ? String(r.remark).trim().slice(0, 200) : null;
    clean.push({ studentId, status: r.status, marks, remark: remark || null });
  }

  await prisma.$transaction(
    clean.map((c) => {
      const old = existingMap.get(c.studentId);
      // if the result changed, the messages sent earlier are out of date
      const changed = old && (old.status !== c.status || old.marks !== c.marks);
      return prisma.weeklyTestResult.upsert({
        where: { testId_studentId: { testId: test.id, studentId: c.studentId } },
        create: { testId: test.id, studentId: c.studentId, status: c.status, marks: c.marks, remark: c.remark },
        update: {
          status: c.status,
          marks: c.marks,
          remark: c.remark,
          ...(changed ? { studentMsgSentAt: null, parentMsgSentAt: null } : {}),
        },
      });
    }),
  );

  await createAuditLog({
    userId: actor.id,
    action: existing.length ? "UPDATE" : "CREATE",
    entity: "WeeklyTestResult",
    entityId: test.id,
    newData: { students: clean.length },
    description: `${actor.name} saved results of weekly test "${test.name}" (${clean.length} students)`,
  });

  return getSheet(userId, id);
};

// ---------- WhatsApp: remember that a message was sent ----------
const markMessage = async (userId, id, body) => {
  const actor = await getActor(userId);
  const test = await loadTest(actor, id);
  const studentId = Number(body.studentId);
  if (!["student", "parent"].includes(body.to)) throw new HttpError(400, "to must be student or parent");

  const result = await prisma.weeklyTestResult.findUnique({
    where: { testId_studentId: { testId: test.id, studentId } },
  });
  if (!result) throw new HttpError(400, "Save the result of this student first");

  const sent = body.sent === false ? null : new Date();
  const saved = await prisma.weeklyTestResult.update({
    where: { id: result.id },
    data: body.to === "student" ? { studentMsgSentAt: sent } : { parentMsgSentAt: sent },
    select: { studentMsgSentAt: true, parentMsgSentAt: true },
  });
  return saved;
};

// ---------- one student's tests (for the profile) ----------
const forStudent = async (userId, studentId) => {
  const actor = await getActor(userId);
  const student = await prisma.student.findUnique({ where: { id: Number(studentId) }, select: { id: true } });
  if (!student) throw new HttpError(404, "Student not found");

  const where = { studentId: student.id };
  if (actor.role === "BRANCH_ADMIN") where.test = { course: { branchId: actor.branchId } };

  const rows = await prisma.weeklyTestResult.findMany({
    where,
    include: { test: { include: testInclude } },
    orderBy: [{ test: { testDate: "desc" } }, { id: "desc" }],
  });

  const tests = rows.map((r) => ({
    testId: r.test.id,
    name: r.test.name,
    testDate: r.test.testDate,
    course: r.test.course.name,
    batch: r.test.batch ? r.test.batch.name : null,
    maxMarks: r.test.maxMarks,
    status: r.status,
    marks: r.marks,
    percentage:
      r.status === "PRESENT" && r.marks !== null ? Math.round((r.marks / r.test.maxMarks) * 1000) / 10 : null,
  }));
  const scored = tests.filter((t) => t.percentage !== null);
  return {
    tests,
    summary: {
      total: tests.length,
      present: tests.filter((t) => t.status === "PRESENT").length,
      absent: tests.filter((t) => t.status === "ABSENT").length,
      averagePercentage: scored.length
        ? Math.round((scored.reduce((a, t) => a + t.percentage, 0) / scored.length) * 10) / 10
        : null,
    },
  };
};

// ---------- report: ranking, trend and low performers of a course (or one batch) ----------
const pct = (marks, max) => Math.round((marks / max) * 1000) / 10;
const avg = (list) => (list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null);

// competition ranking on a number (same value, same rank); null values get no rank
const rankBy = (rows, key) => {
  const values = rows.filter((r) => r[key] !== null).map((r) => r[key]);
  const ranks = new Map();
  for (const r of rows) if (r[key] !== null) ranks.set(r, 1 + values.filter((v) => v > r[key]).length);
  return ranks;
};

const report = async (userId, query) => {
  const actor = await getActor(userId);
  const course = await loadCourse(actor, query.courseId);
  const threshold = query.threshold !== undefined && query.threshold !== "" ? Number(query.threshold) : 40;
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) throw new HttpError(400, "Low-performance limit must be between 0 and 100");

  const where = { courseId: course.id };
  if (query.batchId) where.batchId = checkBatch(course, query.batchId);
  const dateFilter = {};
  if (query.from) dateFilter.gte = toDate(query.from, "from");
  if (query.to) dateFilter.lte = toDate(query.to, "to");
  if (Object.keys(dateFilter).length) where.testDate = dateFilter;

  const tests = await prisma.weeklyTest.findMany({
    where,
    include: { results: { select: { studentId: true, status: true, marks: true } } },
    orderBy: [{ testDate: "asc" }, { id: "asc" }],
    take: 60,
  });
  const students = await enrolledStudents(course.id);

  const rows = students.map((s) => {
    const scores = tests.map((t) => {
      const r = t.results.find((x) => x.studentId === s.id);
      if (!r) return { testId: t.id, status: null, marks: null, pct: null };
      const scored = r.status === "PRESENT" && r.marks !== null;
      return { testId: t.id, status: r.status, marks: r.marks, pct: scored ? pct(r.marks, t.maxMarks) : null };
    });
    const percentages = scores.filter((x) => x.pct !== null).map((x) => x.pct);
    return {
      id: s.id,
      name: s.name,
      phoneNumber: s.phoneNumber,
      parentPhoneNumber: s.parentPhoneNumber,
      avgPct: avg(percentages),
      attended: scores.filter((x) => x.status === "PRESENT").length,
      absent: scores.filter((x) => x.status === "ABSENT").length,
      scores,
    };
  });

  const ranks = rankBy(rows, "avgPct");
  const ranked = rows
    .map((r) => ({ ...r, rank: ranks.get(r) || null, lowPerformance: r.avgPct !== null && r.avgPct < threshold }))
    .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999) || a.name.localeCompare(b.name));

  return {
    course: { id: course.id, name: course.name },
    threshold,
    tests: tests.map((t) => {
      const scored = t.results.filter((r) => r.status === "PRESENT" && r.marks !== null);
      return {
        id: t.id,
        name: t.name,
        testDate: t.testDate,
        maxMarks: t.maxMarks,
        averagePct: avg(scored.map((r) => pct(r.marks, t.maxMarks))),
        present: t.results.filter((r) => r.status === "PRESENT").length,
        absent: t.results.filter((r) => r.status === "ABSENT").length,
      };
    }),
    students: ranked,
  };
};

// ---------- a student's own results ----------
const mine = async (userId) => {
  const me = await prisma.user.findUnique({ where: { id: Number(userId) }, select: { role: true, isActive: true } });
  if (!me || !me.isActive || me.role !== "STUDENT") throw new HttpError(403, "Access Denied");
  const student = await prisma.student.findUnique({ where: { userId: Number(userId) }, select: { id: true } });
  if (!student) throw new HttpError(404, "Student not found");

  const own = await prisma.weeklyTestResult.findMany({
    where: { studentId: student.id },
    include: { test: { include: testInclude } },
    orderBy: [{ test: { testDate: "asc" } }, { id: "asc" }],
  });
  const testIds = own.map((r) => r.testId);
  const everyone = testIds.length
    ? await prisma.weeklyTestResult.findMany({
        where: { testId: { in: testIds }, status: "PRESENT", marks: { not: null } },
        select: { testId: true, marks: true },
      })
    : [];

  const tests = own.map((r) => {
    const peers = everyone.filter((x) => x.testId === r.testId).map((x) => x.marks);
    const scored = r.status === "PRESENT" && r.marks !== null;
    return {
      testId: r.test.id,
      name: r.test.name,
      testDate: r.test.testDate,
      course: r.test.course.name,
      batch: r.test.batch ? r.test.batch.name : null,
      maxMarks: r.test.maxMarks,
      status: r.status,
      marks: r.marks,
      percentage: scored ? pct(r.marks, r.test.maxMarks) : null,
      classAveragePct: peers.length ? avg(peers.map((m) => pct(m, r.test.maxMarks))) : null,
      rank: scored ? 1 + peers.filter((m) => m > r.marks).length : null,
      outOf: peers.length,
    };
  });
  const scoredTests = tests.filter((t) => t.percentage !== null);
  return {
    tests,
    summary: {
      total: tests.length,
      present: tests.filter((t) => t.status === "PRESENT").length,
      absent: tests.filter((t) => t.status === "ABSENT").length,
      averagePercentage: avg(scoredTests.map((t) => t.percentage)),
    },
  };
};

module.exports = { filters, list, create, update, remove, getSheet, saveResults, markMessage, forStudent, report, mine };
