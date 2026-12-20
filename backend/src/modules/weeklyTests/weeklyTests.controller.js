const service = require("./weeklyTests.service");

// Runs a service call and turns thrown errors into clean JSON responses.
const handle = (fn, successStatus = 200) => async (req, res) => {
  try {
    const data = await fn(req);
    return res.status(successStatus).json({ success: true, data });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ success: false, message: err.message });
    }
    console.error("weeklyTests error:", err);
    return res.status(500).json({ success: false, message: "Something went wrong" });
  }
};

const filters = handle((req) => service.filters(req.user.id));
const list = handle((req) => service.list(req.user.id, req.query));
const create = handle((req) => service.create(req.user.id, req.body), 201);
const update = handle((req) => service.update(req.user.id, req.params.id, req.body));
const remove = handle((req) => service.remove(req.user.id, req.params.id));
const sheet = handle((req) => service.getSheet(req.user.id, req.params.id));
const saveResults = handle((req) => service.saveResults(req.user.id, req.params.id, req.body));
const markMessage = handle((req) => service.markMessage(req.user.id, req.params.id, req.body));
const forStudent = handle((req) => service.forStudent(req.user.id, req.params.studentId));

const report = handle((req) => service.report(req.user.id, req.query));
const mine = handle((req) => service.mine(req.user.id));

module.exports = { report, mine, filters, list, create, update, remove, sheet, saveResults, markMessage, forStudent };
