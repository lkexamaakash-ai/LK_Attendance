const express = require("express");
const router = express.Router();

const controller = require("./staffAttendance.controller");
const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");
const { staffReportAccess } = require("../../middleware/branchScope.middleware");

router.post(
  "/",
  protect,
  requireRole("BRANCH_ADMIN", "SUPER_ADMIN"),
  controller.mark,
);

// A staff member can read only their own report; a branch admin only their own branch's staff; super admin anyone.
router.get("/report", protect, staffReportAccess("staffId"), controller.monthlyReport);

router.get(
  "/report/salary-summary/:staffId",
  protect,
  staffReportAccess("staffId"),
  controller.staffSalarySummaryController,
);

router.patch(
  "/update/:attendanceId",
  protect,
  requireRole("BRANCH_ADMIN", "SUPER_ADMIN"),
  controller.updateAttendanceController,
);

router.get(
  "/:attendanceId",
  protect,
  requireRole("BRANCH_ADMIN", "SUPER_ADMIN"),
  controller.fetchstaffAttendanceById,
);

router.delete(
  "/:id",
  protect,
  requireRole("BRANCH_ADMIN", "SUPER_ADMIN"),
  controller.deleteStaffAttendanceController,
);

module.exports = router;
