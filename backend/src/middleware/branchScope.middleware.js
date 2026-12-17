const { prisma } = require("../config/db");

// A branch admin may only see reports of their own branch. The token does not carry the branch,
// so it is read from the database. Super admin sees everything; staff/faculty only themselves.

const deny = (res) => res.status(403).json({ success: false, message: "Access Denied" });

const idFrom = (req, param) => (req.params[param] !== undefined ? req.params[param] : req.query[param]);

const adminBranchId = async (userId) => {
  const me = await prisma.user.findUnique({ where: { id: Number(userId) }, select: { branchId: true } });
  return me?.branchId ?? null;
};

// Report of one staff member: the staff member themself, their branch admin, or a super admin.
const staffReportAccess = (param = "staffId") => async (req, res, next) => {
  try {
    const { role, id: myId } = req.user;
    const targetId = Number(idFrom(req, param));
    if (role === "SUPER_ADMIN") return next();
    if (targetId && targetId === Number(myId)) return next();
    if (role !== "BRANCH_ADMIN" || !targetId) return deny(res);

    const [mine, target] = await Promise.all([
      adminBranchId(myId),
      prisma.user.findUnique({ where: { id: targetId }, select: { branchId: true } }),
    ]);
    if (!target) return res.status(404).json({ success: false, message: "Staff member not found" });
    if (mine == null || target.branchId !== mine) return deny(res);
    next();
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Report of one faculty: the faculty themself, a branch admin of a branch they teach in, or a super admin.
const facultyReportAccess = (param = "facultyId") => async (req, res, next) => {
  try {
    const { role, id: myId } = req.user;
    const targetId = Number(idFrom(req, param));
    if (role === "SUPER_ADMIN") return next();
    if (targetId && targetId === Number(myId)) return next();
    if (role !== "BRANCH_ADMIN" || !targetId) return deny(res);

    const mine = await adminBranchId(myId);
    if (mine == null) return deny(res);
    const link = await prisma.facultyBranch.findFirst({ where: { facultyId: targetId, branchId: mine }, select: { id: true } });
    if (!link) return deny(res);
    req.scopeBranchId = mine; // the report then shows lecture details of this branch only
    next();
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Reports built from a list of branches (req.body.branchIds): a branch admin always gets their own branch only.
const ownBranchOnlyBody = async (req, res, next) => {
  try {
    if (req.user.role === "BRANCH_ADMIN") {
      const mine = await adminBranchId(req.user.id);
      if (mine == null) return deny(res);
      req.body = { ...(req.body || {}), branchIds: [mine] };
    }
    next();
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// Penalty report (?branchId=&facultyId=): super admin any; branch admin only their branch; faculty only themself.
const penaltyReportAccess = async (req, res, next) => {
  try {
    const { role, id: myId } = req.user;
    if (role === "SUPER_ADMIN") return next();
    if (role === "BRANCH_ADMIN") {
      const mine = await adminBranchId(myId);
      if (mine != null && Number(req.query.branchId) === mine) return next();
      return deny(res);
    }
    if (role === "FACULTY" && Number(req.query.facultyId) === Number(myId)) return next();
    return deny(res);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { staffReportAccess, facultyReportAccess, ownBranchOnlyBody, penaltyReportAccess };
