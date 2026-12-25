const service = require("./fees.service");

// Runs a service call and turns thrown errors into clean JSON responses.
const handle = (fn, successStatus = 200) => async (req, res) => {
  try {
    const data = await fn(req);
    return res.status(successStatus).json({ success: true, data });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    console.error("fees error:", err);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
};

module.exports = {
  list: handle((req) => service.list(req.user.id, req.query)),
  getOne: handle((req) => service.getOne(req.user.id, req.params.enrollmentId)),
  savePlan: handle((req) => service.savePlan(req.user.id, req.params.enrollmentId, req.body)),
  deletePlan: handle((req) => service.deletePlan(req.user.id, req.params.enrollmentId)),
  addPayment: handle((req) => service.addPayment(req.user.id, req.params.enrollmentId, req.body), 201),
  deletePayment: handle((req) => service.deletePayment(req.user.id, req.params.paymentId)),
  markReminder: handle((req) => service.markReminder(req.user.id, req.params.enrollmentId)),
};
