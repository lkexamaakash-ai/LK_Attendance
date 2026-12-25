const express = require("express");
const router = express.Router();

const { protect } = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");
const service = require("./registrations.service");

const admins = requireRole("SUPER_ADMIN", "BRANCH_ADMIN");

const handle = (fn) => async (req, res) => {
  try {
    return res.json({ success: true, data: await fn(req) });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    console.error("registrations error:", err);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
};

// Public: the form a student opens from the shared link (no login)
router.get("/form/:token", handle((req) => service.getForm(req.params.token)));
router.post("/form/:token", handle((req) => service.submit(req.params.token, req.body || {})));

// Admins (a branch admin: own branch only)
router.get("/links", protect, admins, handle((req) => service.listLinks(req.user.id)));
router.post("/links", protect, admins, handle((req) => service.createLink(req.user.id, req.body.courseId)));
router.put("/links/:id", protect, admins, handle((req) => service.setLink(req.user.id, req.params.id, req.body.isActive)));
router.get("/", protect, admins, handle((req) => service.listPending(req.user.id)));
router.post("/approve", protect, admins, handle((req) => service.approve(req.user.id, req.body.ids)));
router.post("/reject", protect, admins, handle((req) => service.reject(req.user.id, req.body.ids)));

module.exports = router;
