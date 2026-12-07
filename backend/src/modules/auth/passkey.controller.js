const service = require("./passkey.service");

const handle = (fn) => async (req, res) => {
  try {
    const data = await fn(req);
    return res.json({ success: true, data });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    console.error("passkey error:", err);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
};

module.exports = {
  registrationOptions: handle(service.registrationOptions),
  registrationVerify: handle(service.registrationVerify),
  loginOptions: handle(service.loginOptions),
  loginVerify: handle(service.loginVerify),
  listMine: handle(service.listMine),
  removeMine: handle(service.removeMine),
};
