const dotenv = require("dotenv");
dotenv.config({ quiet: true });
const express = require("express");
const cors = require("cors");
const app = express();
const authRoute = require("./modules/auth/auth.routes");
const branchRoute = require("./modules/branch/branch.route");
const userRoute = require("./modules/users/user.route");
const subjectRoute = require("./modules/subjects/subject.route");
const lectureRoute = require("./modules/lectures/lectures.route");
const classSetupRoute = require("./modules/classSetup/classSetup.route");
const facultyAttRoute = require("./modules/attendance/attendance.route");
const staffAttendanceRoute = require("./modules/staffAttendance/staffAttendance.route");
const batchRoutes = require("./modules/batch/batch.route");
const coursesRoute = require("./modules/courses/courses.route");
const generateReportRoute = require("./modules/report/report.route");
const studentRoute = require("./modules/students/student.route");
const studentAttendanceRoute = require("./modules/studentAttendance/studentAttendance.route");
const weeklyTestsRoute = require("./modules/weeklyTests/weeklyTests.route");
const feesRoute = require("./modules/fees/fees.route");
const morgan = require("morgan");

app.use(morgan("dev"));

const { allowedOrigins } = require("./config/origins"); // extra addresses come from FRONTEND_URL

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    credentials: true,
  }),
);

// app.use(cors());
app.use(express.json({ limit: "300kb" })); // profile photos are sent as a small image string

// Safety net: password hashes and login-lock data are never sent to the browser, whatever a query returns.
const SECRET_KEYS = new Set(["password", "failedLoginAttempts", "lockedUntil"]);
const withoutSecrets = (value) => {
  if (Array.isArray(value)) return value.map(withoutSecrets);
  if (value && typeof value === "object" && !(value instanceof Date)) {
    const out = {};
    for (const [key, v] of Object.entries(value)) {
      if (!SECRET_KEYS.has(key)) out[key] = withoutSecrets(v);
    }
    return out;
  }
  return value;
};
app.use((req, res, next) => {
  const send = res.json.bind(res);
  res.json = (body) => send(withoutSecrets(body));
  next();
});
app.use(express.urlencoded({ extended: true }));

// what a branch admin may still change: remove a faculty attendance entry, change a class's faculty, own profile
const { readOnlyForBranchAdmin } = require("./middleware/branchAdmin.guard");
app.use("/api/lecture", readOnlyForBranchAdmin(["DELETE", /^\/att\/\d+\/?$/], ["POST", /^\/\d+\/change-faculty\/?$/]));
app.use("/api/users", readOnlyForBranchAdmin(["PATCH", /^\/me\/?$/]));
app.use(["/api/branch", "/api/courses", "/api/batch", "/api/subject", "/api/students", "/api/fees", "/api/registrations", "/api/weeklyTests"], readOnlyForBranchAdmin());

app.use("/api/auth", authRoute);
app.use("/api/branch", branchRoute);
app.use("/api/users", userRoute);
app.use("/api/subject", subjectRoute);
app.use("/api/lecture", lectureRoute);
app.use("/api/class-setup", classSetupRoute);
app.use("/api/attendance", facultyAttRoute);
app.use("/api/staffAttendance", staffAttendanceRoute);
app.use("/api/batch", batchRoutes);
app.use("/api/courses", coursesRoute);
app.use("/api/report", generateReportRoute);
app.use("/api/students", studentRoute);
app.use("/api/weeklyTests", weeklyTestsRoute);
app.use("/api/fees", feesRoute);
app.use("/api/registrations", require("./modules/registrations/registrations.route"));
app.use("/api/studentAttendance", studentAttendanceRoute);

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Server up and running",
  });
});

module.exports = app;
