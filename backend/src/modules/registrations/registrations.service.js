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

const MAX_PENDING_PER_LINK = 2000; // stops a leaked link from filling the database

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

// ---------- public form ----------
const openLink = async (token) => {
  const link = await prisma.registrationLink.findUnique({ where: { token: String(token) } });
  if (!link || !link.isActive) throw new HttpError(404, "This registration link is closed or not valid");
  return link;
};

const getForm = async (token) => {
  const link = await openLink(token);
  const course = await prisma.course.findUnique({
    where: { id: link.courseId },
    include: { branch: { select: { name: true } } },
  });
  return { course: course.name, branch: course.branch.name };
};

const text = (v, max) => String(v || "").trim().slice(0, max) || null;
const phone = (v, label) => {
  const p = String(v || "").replace(/\s+/g, "");
  if (!/^\d{10}$/.test(p)) throw new HttpError(400, `${label} must be 10 digits`);
  return p;
};

const submit = async (token, body) => {
  const link = await openLink(token);
  const name = text(body.name, 100);
  if (!name) throw new HttpError(400, "Name is required");
  const data = {
    linkId: link.id,
    name,
    phoneNumber: phone(body.phoneNumber, "Phone number"),
    parentPhoneNumber: body.parentPhoneNumber ? phone(body.parentPhoneNumber, "Parent's phone number") : null,
    email: text(body.email, 150),
    address: text(body.address, 300),
  };
  const pending = await prisma.studentRegistration.count({ where: { linkId: link.id, status: "PENDING" } });
  if (pending >= MAX_PENDING_PER_LINK) throw new HttpError(429, "This link cannot take more forms right now");
  try {
    await prisma.studentRegistration.create({ data });
  } catch (err) {
    // the same number again: keep the first form, so nobody can overwrite another person's details
    if (err.code !== "P2002") throw err;
    throw new HttpError(409, "A form with this phone number was already submitted");
  }
  return { submitted: true };
};

// ---------- links ----------
const shapeLink = (l, courses) => ({
  id: l.id,
  token: l.token,
  isActive: l.isActive,
  course: courses.get(l.courseId)?.name,
  branch: courses.get(l.courseId)?.branch.name,
});

const listLinks = async (userId) => {
  const courses = await courseMap(await getAdmin(userId));
  const links = await prisma.registrationLink.findMany({
    where: { courseId: { in: [...courses.keys()] } },
    orderBy: { id: "desc" },
  });
  return links.map((l) => shapeLink(l, courses));
};

// one link per course: making it again returns (and reopens) the same one
const createLink = async (userId, courseId) => {
  const me = await getAdmin(userId);
  const courses = await courseMap(me);
  const id = Number(courseId);
  if (!courses.has(id)) throw new HttpError(400, "Please choose a course");
  const old = await prisma.registrationLink.findFirst({ where: { courseId: id } });
  const link = old
    ? await prisma.registrationLink.update({ where: { id: old.id }, data: { isActive: true } })
    : await prisma.registrationLink.create({
        data: { courseId: id, createdById: me.id, token: crypto.randomBytes(9).toString("base64url") },
      });
  return shapeLink(link, courses);
};

const setLink = async (userId, linkId, isActive) => {
  const courses = await courseMap(await getAdmin(userId));
  const link = await prisma.registrationLink.findUnique({ where: { id: Number(linkId) } });
  if (!link || !courses.has(link.courseId)) throw new HttpError(404, "Link not found");
  const saved = await prisma.registrationLink.update({ where: { id: link.id }, data: { isActive: Boolean(isActive) } });
  return shapeLink(saved, courses);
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

module.exports = { getForm, submit, listLinks, createLink, setLink, listPending, approve, reject };
