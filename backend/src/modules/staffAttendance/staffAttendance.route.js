const express = require("express");
const router = express.Router();

const controller = require("./staffAttendance.controller");
const { protect } = require("../../middleware/auth.middleware");
const { requireRole, requireSelfOrRole } = require("../../middleware/role.middleware");

router.post(
  "/",
  protect,
  requireRole("BRANCH_ADMIN", "SUPER_ADMIN"),
  controller.mark,
);

// A staff member can read only their own report; admins can read anyone's.
router.get(
  "/report",
  protect,
  requireSelfOrRole("staffId", "BRANCH_ADMIN", "SUPER_ADMIN"),
  controller.monthlyReport,
);

router.get(
  "/report/salary-summary/:staffId",
  protect,
  requireSelfOrRole("staffId", "BRANCH_ADMIN", "SUPER_ADMIN"),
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
