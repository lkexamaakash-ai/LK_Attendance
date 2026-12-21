const express = require("express");
const router = express.Router();

const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");
const controller = require("./fees.controller");

// Fees are for super admins and branch admins only (a branch admin: own branch).
// Faculty, staff and students have no access.
const admins = requireRole("SUPER_ADMIN", "BRANCH_ADMIN");

router.get("/", protect, admins, controller.list);
router.delete("/payments/:paymentId", protect, admins, controller.deletePayment);
router.get("/enrollment/:enrollmentId", protect, admins, controller.getOne);
router.put("/enrollment/:enrollmentId/plan", protect, admins, controller.savePlan);
router.post("/enrollment/:enrollmentId/payments", protect, admins, controller.addPayment);
router.post("/enrollment/:enrollmentId/reminder", protect, admins, controller.markReminder);

module.exports = router;
