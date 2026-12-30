const jwt = require("jsonwebtoken");

// A branch admin only reads this data; courses, batches, subjects and people are managed by the super admin.
// decode() is enough here: every write route still verifies the token in protect.
const readOnlyForBranchAdmin = (...allowed) => (req, res, next) => {
  const user = jwt.decode((req.headers.authorization || "").split(" ")[1] || "");
  if (user?.role !== "BRANCH_ADMIN" || ["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (allowed.some(([method, path]) => method === req.method && path.test(req.path))) return next();
  return res.status(403).json({ message: "Only the super admin can do this" });
};

module.exports = { readOnlyForBranchAdmin };
