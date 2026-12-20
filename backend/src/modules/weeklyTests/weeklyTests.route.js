const express = require("express");
const router = express.Router();

const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");
const controller = require("./weeklyTests.controller");

// Weekly tests are for super admins and branch admins only (a branch admin: own branch).
// Faculty and staff have no access. A student can only read their own results (/mine).
const admins = requireRole("SUPER_ADMIN", "BRANCH_ADMIN");

// a student sees only their own results
router.get("/mine", protect, requireRole("STUDENT"), controller.mine);

router.get("/filters", protect, admins, controller.filters);
router.get("/report", protect, admins, controller.report);
router.get("/student/:studentId", protect, admins, controller.forStudent);
router.get("/", protect, admins, controller.list);
router.post("/", protect, admins, controller.create);
router.get("/:id/sheet", protect, admins, controller.sheet);
router.post("/:id/results", protect, admins, controller.saveResults);
router.post("/:id/message", protect, admins, controller.markMessage);
router.put("/:id", protect, admins, controller.update);
router.delete("/:id", protect, admins, controller.remove);

module.exports = router;
