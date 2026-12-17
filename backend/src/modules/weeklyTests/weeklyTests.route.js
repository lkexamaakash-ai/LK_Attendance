const express = require("express");
const router = express.Router();

const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");
const controller = require("./weeklyTests.controller");

// Weekly tests are for super admins and branch admins only (a branch admin: own branch).
// Faculty, staff and students have no access.
const admins = requireRole("SUPER_ADMIN", "BRANCH_ADMIN");

router.get("/filters", protect, admins, controller.filters);
router.get("/student/:studentId", protect, admins, controller.forStudent);
router.get("/", protect, admins, controller.list);
router.post("/", protect, admins, controller.create);
router.get("/:id/sheet", protect, admins, controller.sheet);
router.post("/:id/results", protect, admins, controller.saveResults);
router.post("/:id/message", protect, admins, controller.markMessage);
router.put("/:id", protect, admins, controller.update);
router.delete("/:id", protect, admins, controller.remove);

module.exports = router;
