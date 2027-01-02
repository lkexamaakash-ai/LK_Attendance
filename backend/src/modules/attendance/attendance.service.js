const { prisma } = require("../../config/db");

// const ALLOWED_MINUTES = 15;
// function calculatePenalty(plannedStart, plannedEnd, actualStart, actualEnd) {
//   const plannedStartTime = new Date(plannedStart);
//   const plannedEndTime = new Date(plannedEnd);
//   const actualStartTime = new Date(actualStart);
//   const actualEndTime = new Date(actualEnd);

//   const lateMinutes = Math.max(
//     0,
//     (actualStartTime - plannedStartTime) / (1000 * 60)
//   );

//   const earlyMinutes = Math.max(
//     0,
//     (plannedEndTime - actualEndTime) / (1000 * 60)
//   );

//   const is_late = lateMinutes > ALLOWED_MINUTES;
//   const isEarly = earlyMinutes > ALLOWED_MINUTES;

//   if (is_late && isEarly) return "BOTH";
//   if (is_late) return "LATE_START";
//   if (isEarly) return "EARLY_END";
//   return "NONE";
// }

const FIFTEEN_MIN = 15 * 60 * 1000;

const LECTURE_MINUTES = 120;
const ALLOWED_MINUTES = 15;

function calculatePenalty({
  plannedStart,
  plannedEnd,
  actualStart,
  actualEnd,
}) {
  // IMPORTANT: convert everything to timestamps (number)
  const pStart = new Date(plannedStart).getTime();
  const pEnd = new Date(plannedEnd).getTime();
  const aStart = new Date(actualStart).getTime();
  const aEnd = new Date(actualEnd).getTime();

  const isLate = aStart - pStart > FIFTEEN_MIN;
  const isEarly = pEnd - aEnd > FIFTEEN_MIN;

  let penalty = "NONE";
  if (isLate && isEarly) penalty = "BOTH";
  else if (isLate) penalty = "LATE_START";
  else if (isEarly) penalty = "EARLY_END";

  return penalty;
}

function mergeDateAndTime(date, time) {
  const d = new Date(date);
  const t = new Date(time);

  d.setHours(t.getHours());
  d.setMinutes(t.getMinutes());
  d.setSeconds(t.getSeconds());
  d.setMilliseconds(0);

  return d;
}

function calculateLectureBasedFacultyBackend({
  plannedStart,
  plannedEnd,
  actualStart,
  actualEnd,
  lectureRate,
  status, // CONDUCTED | CANCELLED | MISSED
  lectureDate,
}) {
  const plannedStartTime = mergeDateAndTime(lectureDate, plannedStart);
  const plannedEndTime = mergeDateAndTime(lectureDate, plannedEnd);
  const actualStartTime = new Date(actualStart);
  const actualEndTime = new Date(actualEnd);

  // ---------- PENALTY LABEL ----------
  const lateMinutes = Math.max(
    0,
    (actualStartTime - plannedStartTime) / (1000 * 60),
  );

  const earlyMinutes = Math.max(
    0,
    (plannedEndTime - actualEndTime) / (1000 * 60),
  );

  let isLate = lateMinutes * (1000 * 60) > FIFTEEN_MIN;
  let isEarly = earlyMinutes * (1000 * 60) > FIFTEEN_MIN;

  let penalty = "NONE";
  if (isLate && isEarly) penalty = "BOTH";
  else if (isLate) penalty = "LATE_START";
  else if (isEarly) penalty = "EARLY_END";
  else if ((lateMinutes + earlyMinutes) * (1000 * 60) >= FIFTEEN_MIN)
    penalty = "BOTH";

  // ---------- WORKED MINUTES ----------
  let workedMinutes = 0;
  if (actualEndTime > actualStartTime) {
    workedMinutes = Math.floor((actualEndTime - actualStartTime) / (1000 * 60));
  }

  let totalPenaltyMin =
    (lateMinutes + earlyMinutes) * (1000 * 60) >= FIFTEEN_MIN
      ? lateMinutes + earlyMinutes
      : 0;

  // ---------- PAYOUT ----------
  let lectureEquivalent = workedMinutes / LECTURE_MINUTES;

  let payout =
    lectureEquivalent <= 0.875
      ? Number((lectureEquivalent * lectureRate).toFixed(2))
      : lectureRate;

  // ---------- STATUS OVERRIDES ----------
  if (status === "CANCELLED") {
    payout = Number((lectureRate / 2).toFixed(2));
  }

  if (status === "MISSED") {
    payout = 0;
  }

  return {
    penalty,
    workedMinutes,
    lectureEquivalent: Number(lectureEquivalent.toFixed(2)),
    payout: Math.floor(payout),
    totalPenaltyMin,
  };
}

// planned time of a class on a date: the schedule slot (IST clock time), else the class's own time
const plannedTimes = async (lecture, date) => {
  const day = new Date(date).toISOString().slice(0, 10);
  const slot = await prisma.facultyDaySchedule.findFirst({
    where: { lectureId: lecture.id, date: new Date(day) },
    orderBy: { startTime: "asc" },
  });
  const at = (t) => new Date(`${day}T${t.toISOString().slice(11, 16)}:00+05:30`);
  return slot
    ? { plannedStart: at(slot.startTime), plannedEnd: at(slot.endTime) }
    : { plannedStart: lecture.startTime, plannedEnd: lecture.endTime };
};

const markLectureAttendance = async ({
  lectureId,
  actualStartTime,
  actualEndTime,
  status,
  date,
  comment,
  plannedStart,
  plannedEnd,
}) => {
  const lecture = await prisma.lectureSchedule.findUnique({
    where: { id: lectureId },
    include: {
      faculty: true,
    },
  });
  if (!lecture) throw new Error("Lecture not found");

  // an extra lecture sends its own time; otherwise the schedule / class time is used
  const planned = plannedStart && plannedEnd ? { plannedStart, plannedEnd } : await plannedTimes(lecture, date);
  if (!(planned.plannedEnd > planned.plannedStart)) throw new Error("End time must be after start time");

  // the same class can be marked again in a day, but not for an overlapping time
  const sameDay = await prisma.lectureAttendance.findMany({ where: { lectureId: lecture.id, date } });
  const clash = sameDay.some((r) => {
    const from = r.plannedStart || r.actualStartTime;
    const to = r.plannedEnd || r.actualEndTime;
    return !from || !to || (from < planned.plannedEnd && to > planned.plannedStart);
  });
  if (clash) throw new Error("Attendance is already marked for this class at this time");

  let penalty = "NONE";
  let payout = 0;
  let penaltyMin = 0;

  if (status === "CANCELLED") {
    if (lecture.faculty.facultyType === "LECTURE_BASED") {
      payout = Math.floor((lecture.faculty.lectureRate || 0) / 2);
    }

    penalty = "NONE";
  } else if (status === "MISSED") {
    payout = 0;
    penalty = "NONE";
  } else {
    const actualStart = mergeDateAndTime(date, actualStartTime);
    const actualEnd = mergeDateAndTime(date, actualEndTime);

    const penalties = calculateLectureBasedFacultyBackend({
      ...planned,
      actualStart,
      actualEnd,
      lectureRate: Number(lecture.faculty.lectureRate),
      status,
      lectureDate: date,
    });

    if (lecture.faculty.facultyType === "LECTURE_BASED") {
      const durationMinutes =
        (new Date(actualEndTime) - new Date(actualStartTime)) / (1000 * 60);

      const lectureHour = durationMinutes / 60;
      const baseHours = 2;

      payout = penalties.payout;
    }
    // late / early minutes are recorded for every faculty
    penaltyMin = Math.round(penalties.totalPenaltyMin);
    penalty = penalties.penalty;
  }

  const data = await prisma.lectureAttendance.create({
    data: {
      // lectureId:lectureId,
      lecture: {
        connect: {
          id: lectureId,
        },
      },
      actualStartTime,
      actualEndTime,
      penalty: penalty,
      payout: payout !== NaN ? payout : 0,
      status,
      date: date,
      ...planned,
      penaltyMin: Number(penaltyMin),
      comment: comment,
    },
    include: {
      lecture: {
        include: {
          subject: {
            include: {
              batch: true,
            },
          },
        },
      },
    },
  });
  return data;
};

// scopeBranchId: when a branch admin asks, lecture counts and penalties are of that branch only,
// while the total payout stays the faculty's full total across all branches.
const getFacultyMonthlySummary = async (facultyId, month, year, scopeBranchId = null) => {
  const faculty = await prisma.user.findUnique({
    where: {
      id: facultyId,
    },
    include: {
      facultyBranches: true,
    },
  });

  if (!faculty || faculty.role !== "FACULTY") {
    throw new Error("Faculty not found");
  }

  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59);

  const branchLectureSummary = {};

  const lectures = await prisma.lectureAttendance.findMany({
    where: {
      lecture: {
        facultyId,
      },
      date: {
        gte: start,
        lte: end,
      },
    },
    include: {
      lecture: {
        include:{
          batch:{
            include:{
              course:true
            }
          }
        }
      },

    },
  });

  let conducted = 0;
  let cancelled = 0;
  let missed = 0;

  let lateCount = 0;
  let earlyCount = 0;
  let bothCount = 0;

  let totalPayout = 0;

  lectures.forEach((l) => {
    if (l.status === "CONDUCTED") conducted++;
    if (l.status === "CANCELLED") cancelled++;
    if (l.status === "MISSED") missed++;

    const branchId = l.lecture.batch.course.branchId;

    if (branchId) {
      if (!branchLectureSummary[branchId]) {
        branchLectureSummary[branchId] = {
          branchId,
          conducted: 0,
          cancelled: 0,
          missed: 0,
          late: 0,
          early: 0,
          both: 0,
        };
      }

      if (l.status === "CONDUCTED") {
        branchLectureSummary[branchId].conducted++;
      }

      if (l.status === "CANCELLED") {
        branchLectureSummary[branchId].cancelled++;
      }

      if (l.status === "MISSED") {
        branchLectureSummary[branchId].missed++;
      }
    }

    const isLate = l.penalty === "LATE_START" || l.penalty === "BOTH";
    const isEarly = l.penalty === "EARLY_END" || l.penalty === "BOTH";

    if (isLate && isEarly) {
      bothCount++;
    } else if (isLate) {
      lateCount++;
    } else if (isEarly) {
      earlyCount++;
    }

    if (branchId && branchLectureSummary[branchId]) {
      if (isLate && isEarly) branchLectureSummary[branchId].both++;
      else if (isLate) branchLectureSummary[branchId].late++;
      else if (isEarly) branchLectureSummary[branchId].early++;
    }

    totalPayout += l.payout || 0;
  });

  const PlannedLectures = await prisma.lectureSchedule.count({
    where: {
      facultyId,
      StartDate: {
        lte: end,
      },
      // not completed before this month began
      OR: [{ completedAt: null }, { completedAt: { gte: start } }],
      ...(scopeBranchId ? { batch: { course: { branchId: Number(scopeBranchId) } } } : {}),
    },
  });

  // a branch admin sees the lecture details of their own branch only
  if (scopeBranchId) {
    const own = branchLectureSummary[scopeBranchId] || {
      branchId: Number(scopeBranchId),
      conducted: 0,
      cancelled: 0,
      missed: 0,
      late: 0,
      early: 0,
      both: 0,
    };
    conducted = own.conducted;
    cancelled = own.cancelled;
    missed = own.missed;
    lateCount = own.late;
    earlyCount = own.early;
    bothCount = own.both;
    for (const key of Object.keys(branchLectureSummary)) {
      if (Number(key) !== Number(scopeBranchId)) delete branchLectureSummary[key];
    }
  }

  const remainingLectures = PlannedLectures - (conducted + cancelled + missed);

  return {
    facultyId,
    month,
    year,
    facultyType: faculty.facultyType,

    PlannedLectures: conducted,
    conducted,
    cancelled,
    missed,
    remainingLectures,

    penalties: {
      late: lateCount,
      early: earlyCount,
      both: bothCount,
    },

    totalPayout: Math.floor(totalPayout),
    branchLectureSummary: Object.values(branchLectureSummary),
    // lectures
  };
};

const updateLectureAttendanceService = async ({
  attendanceId,
  actualStartTime,
  actualEndTime,
  status,
}) => {
  const attendance = await prisma.lectureAttendance.findUnique({
    where: {
      id: attendanceId,
    },
    include: {
      lecture: {
        include: {
          faculty: true,
        },
      },
    },
  });

  if (!attendance) {
    throw new Error("Attendance not found");
  }

  const lecture = attendance.lecture;

  const lectureDate = attendance.date;

  const day = new Date(lectureDate).toISOString().slice(0, 10);
  const start = new Date(`${day}T${actualStartTime}:00+05:30`);
  const end = new Date(`${day}T${actualEndTime}:00+05:30`);

  let payout = 0;
  let penalty = "NONE";
  let penaltyMin = 0;

  if (status === "CANCELLED") {
    payout = Math.floor((lecture.faculty.lectureRate || 0) / 2);
  } else if (status === "MISSED") {
    payout = 0;
  } else {
    const calc = calculateLectureBasedFacultyBackend({
      ...(attendance.plannedStart
        ? { plannedStart: attendance.plannedStart, plannedEnd: attendance.plannedEnd }
        : await plannedTimes(lecture, lectureDate)),
      actualStart: start,
      actualEnd: end,
      lectureRate: lecture.faculty.lectureRate,
      status,
      lectureDate,
    });

    payout = calc.payout;
    penalty = calc.penalty;
    penaltyMin = calc.totalPenaltyMin;
  }

  return await prisma.lectureAttendance.update({
    where: {
      id: attendanceId,
    },
    data: {
      actualStartTime: start,
      actualEndTime: end,
      status,
      payout,
      penalty,
      penaltyMin,
    },
  });
};

const fetchAttendanceService = async (attendanceId) => {
  const attendance = await prisma.lectureAttendance.findUnique({
    where: {
      id: attendanceId,
    },
    include: {
      lecture: {
        include: {
          faculty: {
            select: {
              id: true,
              name: true,
              lectureRate: true,
              facultyType: true,
            },
          },
          subject: true,
          batch: {
            include: {
              course: {
                include: {
                  branch: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!attendance) throw new Error("Attendance not found!!!");

  return attendance;
};

module.exports = {
  markLectureAttendance,
  getFacultyMonthlySummary,
  updateLectureAttendanceService,
  fetchAttendanceService,
};
