const express = require("express");
const router = express.Router();

const { protect } = require("../../middleware/auth.middleware");
const userController = require("./user.controller");
const { requireRole } = require("../../middleware/role.middleware");

router.post("/assign-branch", protect, requireRole("SUPER_ADMIN", "BRANCH_ADMIN"), userController.assignToBranch);

router.post("/assign-branch/bulk", protect, requireRole("SUPER_ADMIN", "BRANCH_ADMIN"), userController.bulkAssignToBranch);

router.get(
  "/allusers",
  protect,
  // requireRole("SUPER_ADMIN"),
  userController.AllUser
);

router.get("/branch/:branchId", protect, userController.listUsersByBranch);

router.post(
  "/make-branch-admin",
  protect,
  requireRole("SUPER_ADMIN"),
  userController.promoteToBranchAdmin
);

router.get(
  "/dashboard",
  protect,
  requireRole("SUPER_ADMIN","BRANCH_ADMIN"),
  userController.DashboardData
)

router.get(
  "/dashboard/summary",
  protect,
  requireRole("SUPER_ADMIN"),
  userController.DashboardSummary
)

router.get(
  "/dashboard/branch-summary",
  protect,
  requireRole("BRANCH_ADMIN"),
  userController.BranchDashboardSummary
)

router.get("/role/dash",protect,userController.userDashboardData)

// my own profile (any role except student); must come before the "/:id" routes
router.get("/me", protect, userController.myProfile);
router.patch("/me", protect, userController.updateMyProfile);

router.patch(
  "/:id",
  protect,
  requireRole("SUPER_ADMIN"),
  userController.update
)

router.delete(
  "/:id",
  protect,
  requireRole("SUPER_ADMIN"),
  userController.remove
)

router.put("/activate/:id",protect,requireRole("SUPER_ADMIN"),userController.activate)

module.exports = router;
