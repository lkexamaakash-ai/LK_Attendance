const { prisma } = require("../../config/db");
const { createAuditLog } = require("../../utils/auditLogger");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const DAY = 24 * 60 * 60 * 1000;
const MODES = ["CASH", "UPI", "BANK", "CHEQUE", "OTHER"];
const EPS = 0.01;

// ---------- helpers ----------
const round2 = (n) => Math.round(Number(n) * 100) / 100;

const toDate = (value, label = "date") => {
  if (!value) throw new HttpError(400, `${label} is required`);
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, `${label} is not valid (use YYYY-MM-DD)`);
  return d;
};

const money = (value, label) => {
  const n = Number(value);
  if (value === "" || value === null || value === undefined || !Number.isFinite(n)) {
    throw new HttpError(400, `${label} must be a number`);
  }
  return round2(n);
};

// today's date in India as a UTC-midnight date
const todayIST = () => {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
};

// Fees are for super admins and branch admins only (a branch admin: own branch).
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

// ---------- the numbers of a plan ----------
// Payments are counted against the installments in the order of their due dates.
const computePlan = (plan, today = todayIST()) => {
  if (!plan) return { status: "NOT_SET", totalFee: 0, paid: 0, pending: 0, overdue: 0, nextDue: null, installments: [] };
  const paid = round2(plan.payments.reduce((a, p) => a + p.amount, 0));
  const pending = Math.max(round2(plan.totalFee - paid), 0);
  let left = paid;
  let overdue = 0;
  let nextDue = null;
  const installments = [...plan.installments]
    .sort((a, b) => a.dueDate - b.dueDate || a.id - b.id)
    .map((i) => {
      const covered = Math.min(left, i.amount);
      left = round2(left - covered);
      const unpaid = round2(i.amount - covered);
      const isOverdue = unpaid > EPS && i.dueDate < today;
      if (isOverdue) overdue = round2(overdue + unpaid);
      if (unpaid > EPS && !nextDue) nextDue = i.dueDate;
      return { id: i.id, amount: i.amount, dueDate: i.dueDate, paid: round2(covered), unpaid, overdue: isOverdue };
    });
  const status = pending <= EPS ? "PAID" : overdue > EPS ? "OVERDUE" : "PENDING";
  return { status, totalFee: plan.totalFee, paid, pending: pending <= EPS ? 0 : pending, overdue, nextDue, installments };
};

const planInclude = {
  installments: true,
  payments: { orderBy: [{ paidOn: "desc" }, { id: "desc" }], include: { receivedBy: { select: { name: true } } } },
};

const enrollmentInclude = {
  student: { select: { id: true, parentPhoneNumber: true, user: { select: { name: true, phoneNumber: true, isActive: true } } } },
  course: { select: { id: true, name: true, branchId: true, branch: { select: { id: true, name: true } } } },
  feePlan: { include: planInclude },
};

const shapeRow = (e, today) => {
  const c = computePlan(e.feePlan, today);
  return {
    enrollmentId: e.id,
    student: {
      id: e.student.id,
      name: e.student.user.name,
      phoneNumber: e.student.user.phoneNumber,
      parentPhoneNumber: e.student.parentPhoneNumber,
    },
    course: { id: e.course.id, name: e.course.name },
    branch: e.course.branch,
    planId: e.feePlan ? e.feePlan.id : null,
    lastReminderAt: e.feePlan ? e.feePlan.lastReminderAt : null,
    status: c.status,
    totalFee: c.totalFee,
    paid: c.paid,
    pending: c.pending,
    overdue: c.overdue,
    nextDue: c.nextDue,
  };
};

const loadEnrollment = async (actor, enrollmentId) => {
  const e = await prisma.enrollment.findUnique({ where: { id: Number(enrollmentId) }, include: enrollmentInclude });
  if (!e) throw new HttpError(404, "Enrollment not found");
  if (actor.role === "BRANCH_ADMIN" && e.course.branchId !== actor.branchId) {
    throw new HttpError(403, "This student's course belongs to another branch");
  }
  return e;
};

// ---------- list ----------
const list = async (userId, query) => {
  const actor = await getActor(userId);
  const where = { student: { user: { isActive: true } } };
  const courseWhere = {};
  if (actor.role === "BRANCH_ADMIN") courseWhere.branchId = actor.branchId;
  else if (query.branchId) courseWhere.branchId = Number(query.branchId);
  if (query.courseId) where.courseId = Number(query.courseId);
  if (Object.keys(courseWhere).length) where.course = courseWhere;

  const q = String(query.q || "").trim();
  if (q) {
    const digits = q.replace(/\D/g, "");
    where.student = {
      user: {
        isActive: true,
        OR: [{ name: { contains: q, mode: "insensitive" } }, ...(digits ? [{ phoneNumber: { contains: digits } }] : [])],
      },
    };
  }

  const enrollments = await prisma.enrollment.findMany({
    where,
    include: enrollmentInclude,
    orderBy: [{ student: { user: { name: "asc" } } }],
    take: 3000,
  });

  const today = todayIST();
  let rows = enrollments.map((e) => shapeRow(e, today));

  const status = String(query.status || "").toUpperCase();
  const allRows = rows;
  if (["PENDING", "OVERDUE", "PAID", "NOT_SET"].includes(status)) rows = rows.filter((r) => r.status === status);
  else if (status === "DUE") rows = rows.filter((r) => r.status === "PENDING" || r.status === "OVERDUE");

  // "All" and "Fee not set": newest admission first. Other filters: overdue first, then the nearest due date.
  const newestFirst = !status || status === "NOT_SET";
  const order = { OVERDUE: 0, PENDING: 1, NOT_SET: 2, PAID: 3 };
  rows.sort((a, b) =>
    newestFirst
      ? b.enrollmentId - a.enrollmentId
      : order[a.status] - order[b.status] ||
      (a.nextDue ? a.nextDue.getTime() : Infinity) - (b.nextDue ? b.nextDue.getTime() : Infinity) ||
      a.student.name.localeCompare(b.student.name),
  );

  const sum = (key, from = rows) => round2(from.reduce((a, r) => a + r[key], 0));
  const pageSize = Math.min(Math.max(Number(query.pageSize) || 50, 1), 200);
  const page = Math.max(Number(query.page) || 1, 1);
  return {
    summary: {
      students: rows.length,
      totalFee: sum("totalFee"),
      paid: sum("paid"),
      pending: sum("pending"),
      overdue: sum("overdue"),
      notSet: allRows.filter((r) => r.status === "NOT_SET").length,
    },
    total: rows.length,
    page,
    pageSize,
    rows: rows.slice((page - 1) * pageSize, page * pageSize),
  };
};

// ---------- one enrollment in full ----------
const getOne = async (userId, enrollmentId) => {
  const actor = await getActor(userId);
  const e = await loadEnrollment(actor, enrollmentId);
  const c = computePlan(e.feePlan);
  return {
    ...shapeRow(e, todayIST()),
    installments: c.installments,
    payments: e.feePlan
      ? e.feePlan.payments.map((p) => ({
          id: p.id,
          amount: p.amount,
          paidOn: p.paidOn,
          mode: p.mode,
          note: p.note,
          receivedBy: p.receivedBy.name,
        }))
      : [],
  };
};

// ---------- plan: total fee + installments ----------
const savePlan = async (userId, enrollmentId, body) => {
  const actor = await getActor(userId);
  const e = await loadEnrollment(actor, enrollmentId);

  const totalFee = money(body.totalFee, "Total fee");
  if (totalFee <= 0) throw new HttpError(400, "Total fee must be more than 0");
  const input = Array.isArray(body.installments) ? body.installments : [];
  if (input.length === 0) throw new HttpError(400, "Add at least one installment with its due date");
  if (input.length > 24) throw new HttpError(400, "Too many installments (24 at most)");

  const installments = input.map((i, n) => {
    const amount = money(i.amount, `Installment ${n + 1} amount`);
    if (amount <= 0) throw new HttpError(400, `Installment ${n + 1} amount must be more than 0`);
    return { amount, dueDate: toDate(i.dueDate, `Installment ${n + 1} due date`) };
  });
  const sum = round2(installments.reduce((a, i) => a + i.amount, 0));
  if (Math.abs(sum - totalFee) > EPS) {
    throw new HttpError(400, `The installments add up to ${sum}, but the total fee is ${totalFee}`);
  }

  const alreadyPaid = e.feePlan ? round2(e.feePlan.payments.reduce((a, p) => a + p.amount, 0)) : 0;
  if (totalFee + EPS < alreadyPaid) {
    throw new HttpError(400, `${alreadyPaid} is already paid, so the total fee cannot be less than that`);
  }

  const plan = await prisma.$transaction(async (tx) => {
    let p = e.feePlan;
    if (p) {
      await tx.feeInstallment.deleteMany({ where: { planId: p.id } });
      p = await tx.studentFeePlan.update({ where: { id: p.id }, data: { totalFee } });
    } else {
      p = await tx.studentFeePlan.create({ data: { enrollmentId: e.id, totalFee } });
    }
    await tx.feeInstallment.createMany({ data: installments.map((i) => ({ ...i, planId: p.id })) });
    return p;
  });

  await createAuditLog({
    userId: actor.id,
    action: e.feePlan ? "UPDATE" : "CREATE",
    entity: "StudentFeePlan",
    entityId: plan.id,
    oldData: e.feePlan ? { totalFee: e.feePlan.totalFee } : undefined,
    newData: { totalFee, installments: installments.length },
    description: `${actor.name} ${e.feePlan ? "changed" : "set"} the fee plan of ${e.student.user.name} (${e.course.name}) to ${totalFee} in ${installments.length} installment(s)`,
  });
  return getOne(userId, enrollmentId);
};

// Removes the whole fee of one course: installments and payments go with the plan (cascade).
const deletePlan = async (userId, enrollmentId) => {
  const actor = await getActor(userId);
  const e = await loadEnrollment(actor, enrollmentId);
  if (!e.feePlan) throw new HttpError(404, "No fee is set for this student");
  const payments = await prisma.feePayment.findMany({
    where: { planId: e.feePlan.id },
    select: { amount: true, paidOn: true, mode: true, note: true, receivedById: true },
  });
  await prisma.studentFeePlan.delete({ where: { id: e.feePlan.id } });
  await createAuditLog({
    userId: actor.id,
    action: "DELETE",
    entity: "StudentFeePlan",
    entityId: e.feePlan.id,
    oldData: { totalFee: e.feePlan.totalFee, payments },
    description: `${actor.name} deleted the fee of ${e.student.user.name} (${e.course.name}), total ${e.feePlan.totalFee} with ${payments.length} payment(s)`,
  });
  return getOne(userId, enrollmentId);
};

// ---------- payments ----------
const addPayment = async (userId, enrollmentId, body) => {
  const actor = await getActor(userId);
  const e = await loadEnrollment(actor, enrollmentId);
  if (!e.feePlan) throw new HttpError(400, "Set the fee plan of this student first");

  const amount = money(body.amount, "Amount");
  if (amount <= 0) throw new HttpError(400, "Amount must be more than 0");
  const paidOn = toDate(body.paidOn, "Payment date");
  if (paidOn > todayIST()) throw new HttpError(400, "The payment date cannot be in the future");
  const mode = String(body.mode || "CASH").toUpperCase();
  if (!MODES.includes(mode)) throw new HttpError(400, `Payment mode must be one of ${MODES.join(", ")}`);
  const note = body.note ? String(body.note).trim().slice(0, 200) : null;

  const { pending } = computePlan(e.feePlan);
  if (amount > pending + EPS) throw new HttpError(400, `Only ${pending} is pending. The amount cannot be more than that.`);

  const payment = await prisma.feePayment.create({
    data: { planId: e.feePlan.id, amount, paidOn, mode, note, receivedById: actor.id },
  });
  await createAuditLog({
    userId: actor.id,
    action: "CREATE",
    entity: "FeePayment",
    entityId: payment.id,
    newData: { amount, paidOn, mode },
    description: `${actor.name} received ${amount} (${mode}) from ${e.student.user.name} for ${e.course.name}`,
  });
  return getOne(userId, enrollmentId);
};

const deletePayment = async (userId, paymentId) => {
  const actor = await getActor(userId);
  const payment = await prisma.feePayment.findUnique({
    where: { id: Number(paymentId) },
    include: { plan: { select: { enrollmentId: true } } },
  });
  if (!payment) throw new HttpError(404, "Payment not found");
  const e = await loadEnrollment(actor, payment.plan.enrollmentId);
  await prisma.feePayment.delete({ where: { id: payment.id } });
  await createAuditLog({
    userId: actor.id,
    action: "DELETE",
    entity: "FeePayment",
    entityId: payment.id,
    oldData: { amount: payment.amount, paidOn: payment.paidOn, mode: payment.mode },
    description: `${actor.name} removed a payment of ${payment.amount} of ${e.student.user.name} (${e.course.name})`,
  });
  return getOne(userId, payment.plan.enrollmentId);
};

// ---------- remember that a reminder was opened in WhatsApp ----------
const markReminder = async (userId, enrollmentId) => {
  const actor = await getActor(userId);
  const e = await loadEnrollment(actor, enrollmentId);
  if (!e.feePlan) throw new HttpError(400, "Set the fee plan of this student first");
  const saved = await prisma.studentFeePlan.update({
    where: { id: e.feePlan.id },
    data: { lastReminderAt: new Date() },
    select: { lastReminderAt: true },
  });
  return saved;
};

module.exports = { list, getOne, savePlan, deletePlan, addPayment, deletePayment, markReminder, computePlan };
