const express = require("express");
const router = express.Router();

const controller = require("./lectureReport.controller");
const { protect } = require("../../middleware/auth.middleware");
const { penaltyReportAccess } = require("../../middleware/branchScope.middleware");

router.get(
  "/penalty-report",
  protect,
  penaltyReportAccess,
  controller.penaltyReport
);

module.exports = router;
