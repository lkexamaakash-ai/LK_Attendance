const express = require("express");
const router = express.Router();

const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");
const service = require("./registrations.service");

const admins = requireRole("SUPER_ADMIN", "BRANCH_ADMIN");
const superOnly = requireRole("SUPER_ADMIN"); // the registration link

const handle = (fn) => async (req, res) => {
  try {
    return res.json({ success: true, data: await fn(req) });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    console.error("registrations error:", err);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
};

// Public: the one common form (no login)
router.get("/form", handle(() => service.getForm()));
router.post("/form", handle((req) => service.submit(req.body || {})));

// Admins (a branch admin: own branch only)
router.get("/status", protect, superOnly, handle((req) => service.getStatus(req.user.id)));
router.put("/status", protect, superOnly, handle((req) => service.setStatus(req.user.id, req.body.isOpen)));
router.get("/", protect, admins, handle((req) => service.listPending(req.user.id)));
router.post("/approve", protect, admins, handle((req) => service.approve(req.user.id, req.body.ids)));
router.post("/reject", protect, admins, handle((req) => service.reject(req.user.id, req.body.ids)));

module.exports = router;
