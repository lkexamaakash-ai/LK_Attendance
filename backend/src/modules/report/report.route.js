const express = require("express");
const router = express.Router();

const reportController = require("./report.controller");
const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");
const { ownBranchOnlyBody } = require("../../middleware/branchScope.middleware");

router.post(
  "/generate",
  protect,
  requireRole("SUPER_ADMIN", "BRANCH_ADMIN"),
  ownBranchOnlyBody,
  reportController.generateReportController
);

module.exports = router