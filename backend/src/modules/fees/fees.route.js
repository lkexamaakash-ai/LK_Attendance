const express = require("express");
const router = express.Router();

const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");
const controller = require("./fees.controller");

// Super admins and branch admins can see fees (a branch admin: own branch), only a super admin can change them.
// Faculty, staff and students have no access.
const admins = requireRole("SUPER_ADMIN", "BRANCH_ADMIN");
const superOnly = requireRole("SUPER_ADMIN");

router.get("/", protect, admins, controller.list);
router.delete("/payments/:paymentId", protect, superOnly, controller.deletePayment);
router.get("/enrollment/:enrollmentId", protect, admins, controller.getOne);
router.put("/enrollment/:enrollmentId/plan", protect, superOnly, controller.savePlan);
router.delete("/enrollment/:enrollmentId/plan", protect, superOnly, controller.deletePlan);
router.post("/enrollment/:enrollmentId/payments", protect, superOnly, controller.addPayment);
router.post("/enrollment/:enrollmentId/reminder", protect, admins, controller.markReminder);

module.exports = router;
