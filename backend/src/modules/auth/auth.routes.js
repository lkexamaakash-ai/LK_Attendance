const express = require("express");
const router = express.Router();
const {
  login,
  register,
  bulkRegister,
  AdminRegister,
  changingPass,
  updatePass,
  firstLoginChangePassword,
} = require("./auth.controller");
const {
  protect,
  protectAllowPasswordPending,
} = require("../../middleware/auth.middleware");
const { requireRole } = require("../../middleware/role.middleware");
const passkey = require("./passkey.controller");

// Only a super admin can create users (in any branch)
router.post("/register", protect, requireRole("SUPER_ADMIN"), register);
router.post(
  "/register/bulk",
  protect,
  requireRole("SUPER_ADMIN"),
  bulkRegister,
);

router.post("/register_super", AdminRegister);
router.post("/login", login);

router.put("/changepass/:id", protect, changingPass);

// Used right after the first login with the default password
router.put(
  "/first-login-password",
  protectAllowPasswordPending,
  firstLoginChangePassword,
);

// Fingerprint (passkey) login
router.post("/passkey/login/options", passkey.loginOptions); // not logged in yet
router.post("/passkey/login/verify", passkey.loginVerify);
router.get("/passkeys", protect, passkey.listMine);
router.post("/passkey/register/options", protect, passkey.registrationOptions);
router.post("/passkey/register/verify", protect, passkey.registrationVerify);
router.delete("/passkeys/:id", protect, passkey.removeMine);

router.put("/update-password", protect, requireRole("SUPER_ADMIN"), updatePass);

module.exports = router;
