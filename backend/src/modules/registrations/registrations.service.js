const crypto = require("crypto");
const bcrypt = require("bcrypt");
const { prisma } = require("../../config/db");
const { createAuditLog } = require("../../utils/auditLogger");
const { createOne, getDefaultPassword } = require("../students/student.service");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const MAX_PENDING = 3000; // stops misuse of the public form from filling the database

const getAdmin = async (userId) => {
  const me = await prisma.user.findUnique({
    where: { id: Number(userId) },
    select: { id: true, name: true, role: true, branchId: true },
  });
  if (!me) throw new HttpError(401, "User not found");
  if (me.role === "BRANCH_ADMIN" && !me.branchId) throw new HttpError(403, "No branch is assigned to you");
  return me;
};

// Courses this admin may work with: id -> { id, name, branchId, branch }
const courseMap = async (me) => {
  const courses = await prisma.course.findMany({
    where: me && me.role === "BRANCH_ADMIN" ? { branchId: me.branchId } : {},
    include: { branch: { select: { name: true } } },
  });
  return new Map(courses.map((c) => [c.id, c]));
};

// ---------- public form (one common link) ----------
// Each course has one RegistrationLink row (made when first needed). isActive=false means closed.
const closedCourseIds = async () => {
  const closed = await prisma.registrationLink.findMany({ where: { isActive: false }, select: { courseId: true } });
  return new Set(closed.map((l) => l.courseId));
};

const linkFor = async (courseId, createdById = 0) =>
  (await prisma.registrationLink.findFirst({ where: { courseId }, orderBy: { id: "asc" } })) ||
  prisma.registrationLink.create({ data: { courseId, createdById, token: crypto.randomBytes(9).toString("base64url") } });

// branches with their open courses, for the two dropdowns of the form
const getForm = async () => {
  const closed = await closedCourseIds();
  const branches = await prisma.branch.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, courses: { orderBy: { name: "asc" }, select: { id: true, name: true } } },
  });
  return branches
    .map((b) => ({ ...b, courses: b.courses.filter((c) => !closed.has(c.id)) }))
    .filter((b) => b.courses.length > 0);
};

const text = (v, max) => String(v || "").trim().slice(0, max) || null;
const phone = (v, label) => {
  const p = String(v || "").replace(/\s+/g, "");
  if (!/^\d{10}$/.test(p)) throw new HttpError(400, `${label} must be 10 digits`);
  return p;
};

const submit = async (body) => {
  const courseId = Number(body.courseId);
  const branches = await getForm();
  if (!branches.some((b) => b.courses.some((c) => c.id === courseId))) {
    throw new HttpError(400, "Please choose your branch and course");
  }
  const name = text(body.name, 100);
  if (!name) throw new HttpError(400, "Name is required");
  const details = {
    name,
    phoneNumber: phone(body.phoneNumber, "Phone number"),
    parentPhoneNumber: phone(body.parentPhoneNumber, "Parent's phone number"),
    email: text(body.email, 150),
    address: text(body.address, 300),
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email || "")) throw new HttpError(400, "Please enter a valid email");
  const pending = await prisma.studentRegistration.count({ where: { status: "PENDING" } });
  if (pending >= MAX_PENDING) throw new HttpError(429, "Registration cannot take more forms right now");

  // one waiting form per phone number, so nobody can overwrite another person's details
  const duplicate = new HttpError(409, "A form with this phone number was already submitted");
  if (await prisma.studentRegistration.findFirst({ where: { phoneNumber: details.phoneNumber, status: "PENDING" } })) {
    throw duplicate;
  }
  const link = await linkFor(courseId);
  try {
    await prisma.studentRegistration.create({ data: { ...details, linkId: link.id } });
  } catch (err) {
    if (err.code !== "P2002") throw err;
    throw duplicate;
  }
  return { submitted: true };
};

// ---------- open / close (a branch admin: only the courses of their branch) ----------
const getStatus = async (userId) => {
  const courses = await courseMap(await getAdmin(userId));
  const closed = await closedCourseIds();
  return { isOpen: [...courses.keys()].some((id) => !closed.has(id)) };
};

const setStatus = async (userId, isOpen) => {
  const me = await getAdmin(userId);
  const ids = [...(await courseMap(me)).keys()];
  for (const id of ids) await linkFor(id, me.id);
  await prisma.registrationLink.updateMany({ where: { courseId: { in: ids } }, data: { isActive: Boolean(isOpen) } });
  return { isOpen: Boolean(isOpen) };
};

// ---------- approval ----------
const pendingWhere = (courses) => ({ status: "PENDING", link: { courseId: { in: [...courses.keys()] } } });

const listPending = async (userId) => {
  const courses = await courseMap(await getAdmin(userId));
  const rows = await prisma.studentRegistration.findMany({
    where: pendingWhere(courses),
    include: { link: { select: { courseId: true } } },
    orderBy: { id: "asc" },
  });
  const taken = rows.length
    ? await prisma.user.findMany({
        where: { phoneNumber: { in: rows.map((r) => r.phoneNumber) } },
        select: { phoneNumber: true },
      })
    : [];
  const takenSet = new Set(taken.map((u) => u.phoneNumber));
  return rows.map(({ link, ...r }) => ({
    ...r,
    course: courses.get(link.courseId)?.name,
    branch: courses.get(link.courseId)?.branch.name,
    alreadyRegistered: takenSet.has(r.phoneNumber),
  }));
};

const pickRows = async (courses, ids) => {
  const list = Array.isArray(ids) ? ids.map(Number).filter(Number.isInteger) : [];
  if (list.length === 0) throw new HttpError(400, "Please select at least one form");
  if (list.length > 100) throw new HttpError(400, "Select at most 100 at a time");
  return prisma.studentRegistration.findMany({
    where: { ...pendingWhere(courses), id: { in: list } },
    include: { link: { select: { courseId: true } } },
  });
};

const approve = async (userId, ids) => {
  const me = await getAdmin(userId);
  const courses = await courseMap(me);
  const rows = await pickRows(courses, ids);
  const hashedPassword = await bcrypt.hash(getDefaultPassword(), 10);
  let approved = 0;
  const errors = [];

  for (const r of rows) {
    // claim the form first, so two clicks cannot add the same student twice
    const claim = await prisma.studentRegistration.updateMany({
      where: { id: r.id, status: "PENDING" },
      data: { status: "APPROVED", reviewedById: me.id, reviewedAt: new Date() },
    });
    if (!claim.count) continue;
    try {
      const course = courses.get(r.link.courseId);
      const created = await createOne({
        branchId: course.branchId,
        items: [{ courseId: course.id, start: null, end: null }],
        input: r,
        hashedPassword,
      });
      await prisma.studentRegistration.update({ where: { id: r.id }, data: { studentId: created.studentId } });
      approved += 1;
    } catch (err) {
      await prisma.studentRegistration.update({
        where: { id: r.id },
        data: { status: "PENDING", reviewedById: null, reviewedAt: null },
      });
      if (!err.status) console.error("approve registration:", err);
      errors.push({ name: r.name, message: err.status ? err.message : "Could not add this student" });
    }
  }

  if (approved) {
    await createAuditLog({
      userId: me.id,
      action: "CREATE",
      entity: "Student",
      entityId: me.id,
      description: `${me.name} approved ${approved} student registration(s)`,
    });
  }
  return { approved, errors };
};

// rejected forms are removed, so the student can fill the form again
const reject = async (userId, ids) => {
  const rows = await pickRows(await courseMap(await getAdmin(userId)), ids);
  const { count } = await prisma.studentRegistration.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  return { rejected: count };
};

module.exports = { getForm, submit, getStatus, setStatus, listPending, approve, reject };
