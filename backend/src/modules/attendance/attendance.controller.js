const { createAuditLog } = require("../../utils/auditLogger");
const {
  markLectureAttendance,
  getFacultyMonthlySummary,
  updateLectureAttendanceService,
  fetchAttendanceService,
} = require("./attendance.service");

const markAttendance = async (req, res) => {
  try {
    const {
      lectureId,
      actualStartTime,
      actualEndTime,
      payout,
      status,
      date,
      comment,
      plannedStart,
      plannedEnd,
    } = req.body;

    const record = await markLectureAttendance({
      lectureId: Number(lectureId),
      actualStartTime: new Date(actualStartTime),
      actualEndTime: new Date(actualEndTime),
      status: status,
      payout: Number(payout),
      date: new Date(date),
      comment: comment,
      plannedStart: plannedStart ? new Date(plannedStart) : undefined,
      plannedEnd: plannedEnd ? new Date(plannedEnd) : undefined,
    });

    let d = await createAuditLog({
      userId: req.user.id,
      action: "MARK_ATTENDANCE",
      entity: "LECTURE_ATTENDANCE",
      entityId: record.id,

      oldData: undefined,

      newData: {
        lectureId,
        actualStartTime,
        actualEndTime,
        payout,
        status,
        date,
      },

      description: `Lecture attendance marked for lecture ${record.lecture.subject.name}-${record.lecture.subject.batch.name}`,
    });

    res.json({
      success: true,
      message: "Lecture attendance marked",
      data: record,
    });
  } catch (error) {
    res.status(400).json({
      message: error.message,
    });
  }
};

const facultyMonthlySummaryController = async (req, res) => {
  try {
    const { facultyId } = req.params;
    const { month, year } = req.query;

    const summary = await getFacultyMonthlySummary(
      Number(facultyId),
      Number(month),
      Number(year),
      req.scopeBranchId || null,
    );

    res.json({
      message: "Summary for lecture Based",
      data: summary,
      success: true,
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

const updateLectureAttendanceController = async (req, res) => {
  try {
    const { attendanceId } = req.params;

    const result = await updateLectureAttendanceService({
      attendanceId: Number(attendanceId),
      actualStartTime: req.body.actualStartTime,
      actualEndTime: req.body.actualEndTime,
      status: req.body.status,
    });

    res.status(200).json({
      success: true,
      data: result,
      message: "Lecture attendance updated successfully",
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

const fetchAttendanceController = async (req, res) => {
  try {
    const { attendanceId } = req.params;

    const result = await fetchAttendanceService(Number(attendanceId));

    res.status(200).json({
      message: "Attendance Fetched Successfully",
      data: result,
      success: true,
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message,
    });
  }
};

module.exports = {
  markAttendance,
  facultyMonthlySummaryController,
  updateLectureAttendanceController,
  fetchAttendanceController,
};
