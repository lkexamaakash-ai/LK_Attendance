const { prisma } = require("../../config/db");

function getPerMinuteRate(monthlySalary, workingMinutesPerDay, workingDays) {
  return monthlySalary / (workingDays * workingMinutesPerDay);
}

const getDaysInCurrentMonth = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
};

function calculateStaffAttendance({
  shiftStartTime,
  actualInTime,
  actualOutTime,
  monthlySalary,
  workingMinutesPerDay,
  status,
}) {
  const GRACE_MINUTES = 15;
  const FIXED_PENALTY = 50;

  const workingDays = getDaysInCurrentMonth();
  const perMinuteRate = monthlySalary / (workingDays * workingMinutesPerDay);

  console.log(status);
  if (status === "ONLEAVE") {
    return {
      lateMinutes: 0,
      isLate: false,

      actualWorkedMinutes: 0,
      shortfallMinutes: 0,

      fixedPenalty: 0,
      extraPenalty: 0,
      totalPenalty: 0,

      overtimeMinutes: 0,
      overtimePay: 0,

      perMinuteRate: Number(perMinuteRate.toFixed(2)),
    };
  }

  // -------- ACTUAL WORK --------
  const actualWorkedMinutes = Math.max(
    0,
    Math.floor((actualOutTime - actualInTime) / (1000 * 60)),
  );

  // -------- REQUIRED --------
  const requiredMinutes = workingMinutesPerDay;

  // -------- LATE --------
  const lateMinutes = Math.max(
    0,
    Math.floor((actualInTime - shiftStartTime) / (1000 * 60)),
  );

  // -------- SHORTFALL --------
  const shortfallMinutes = Math.max(0, requiredMinutes - actualWorkedMinutes);

  const isLate = lateMinutes > GRACE_MINUTES;
  const fixedPenalty = isLate ? FIXED_PENALTY : 0;

  let extraPenalty = 0;

  if (shortfallMinutes > GRACE_MINUTES) {
    const penaltyMinutes = shortfallMinutes;
    extraPenalty = Number((penaltyMinutes * perMinuteRate).toFixed(2));
  }

  // -------- OVERTIME --------
  const extraMinutes = Math.max(0, actualWorkedMinutes - requiredMinutes);

  const overtimeMinutes =
    Math.floor(extraMinutes) >= 30 ? Math.floor(extraMinutes) : 0;
  const overtimePay =
    overtimeMinutes >= 30 ? Math.floor(overtimeMinutes * perMinuteRate) : 0;

  return {
    lateMinutes,
    isLate,

    actualWorkedMinutes,
    shortfallMinutes,

    fixedPenalty,
    extraPenalty,
    totalPenalty: Number((fixedPenalty + extraPenalty).toFixed(2)),

    overtimeMinutes,
    overtimePay,

    perMinuteRate: Number(perMinuteRate.toFixed(2)),
  };
}

const markStaffAttendance = async ({
  staffId,
  branchId,
  shiftStartTime,
  shiftEndTime,
  actualInTime,
  actualOutTime,
  date,
  status,
}) => {
  const staff = await prisma.user.findUnique({
    where: { id: staffId },
  });

  if (!staff || !staff.salary || !staff.workingMinutesPerDay) {
    throw new Error("Staff salary or working time not configured");
  }

  const calc = calculateStaffAttendance({
    shiftStartTime: new Date(shiftStartTime),
    shiftEndTime: new Date(shiftEndTime),
    actualInTime: new Date(actualInTime),
    actualOutTime: new Date(actualOutTime),
    monthlySalary: staff.salary,
    workingMinutesPerDay: staff.workingMinutesPerDay,
    status,
  });

  // let date1 = new Date();
  // let date = new Date(date1.setHours(0, 0, 0, 0));

  const attendanceDate = new Date(date);
  attendanceDate.setUTCHours(0, 0, 0, 0);

  return await prisma.staffAttendance.create({
    data: {
      staffId,
      branchId,
      date: attendanceDate,
      shiftStartTime,
      shiftEndTime,
      actualInTime,
      actualOutTime,
      status,

      isLate: calc.isLate,
      lateMinutes: Math.floor(calc.lateMinutes),
      extraPenalty: Math.floor(calc.extraPenalty),
      totalPenalty: Math.floor(calc.totalPenalty),

      overtimeMinutes: Math.floor(calc.overtimeMinutes),
      overtimePay: Math.floor(calc.overtimePay),
    },
  });
};

const getStaffMonthlyReport = async (staffId, month, year) => {
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59);

  return await prisma.staffAttendance.findMany({
    where: {
      staffId,
      date: {
        gte: start,
        lte: end,
      },
    },
  });
};

const getStaffMonthlySalarySummary = async (staffId, month, year) => {
  const staff = await prisma.user.findUnique({
    where: { id: staffId },
  });

  const daysInMonth = new Date(year, month, 0).getDate();
  const perDaySalary = staff.salary / daysInMonth;

  if (!staff || !staff.salary) {
    throw new Error("Staff salary not configured");
  }

  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59);

  const attendance = await prisma.staffAttendance.findMany({
    where: {
      staffId,
      date: {
        gte: start,
        lte: end,
      },
    },
  });

  let fixedLatePenalties = 0;
  let totalExtaPenalties = 0;
  let totalOvertimePay = 0;
  let lateDaysCount = 0;
  let totalPenalties = 0;
  let leaveDays = 0;
  const PAID_LEAVE_LIMIT = 4;
  let extraPay = 0;

  attendance.forEach((a) => {
    if (a.status === "ONLEAVE") {
      leaveDays += 1;
      return;
    }
    if (a.isLate) {
      lateDaysCount += 1;
      fixedLatePenalties += 50;
    }

    totalExtaPenalties += a.extraPenalty || 0;
    totalPenalties += a.totalPenalty || 0;
    totalOvertimePay += a.overtimePay || 0;
  });

  const unpaidLeaveDays = Math.max(0, leaveDays - PAID_LEAVE_LIMIT);
  const leaveDeduction = unpaidLeaveDays * perDaySalary;
  extraPay = (PAID_LEAVE_LIMIT - leaveDays) * perDaySalary;

  const netPay =
    staff.salary -
    fixedLatePenalties -
    totalExtaPenalties +
    // leaveDeduction +
    totalOvertimePay +
    extraPay;

  return {
    staffId,
    month,
    year,

    monthlySalary: staff.salary,

    breakdown: {
      daysInMonth,
      perDaySalary: Math.floor(perDaySalary),
      leaveDays,
      paidLeavesUsed: Math.min(leaveDays, PAID_LEAVE_LIMIT),
      unpaidLeaveDays,
      leaveDeduction: Math.floor(leaveDeduction),

      lateDays: lateDaysCount,
      fixedLatePenalties,
      totalExtaPenalties,
      totalOvertimePay,
      extraPay,
    },
    netPay: Math.max(0, Math.floor(netPay.toFixed(2))),
  };
};

const updateAttendanceService = async ({
  attendanceId,
  actualInTime,
  actualOutTime,
  status,
  isLate,
}) => {
  const attendance = await prisma.staffAttendance.findUnique({
    where: {
      id: attendanceId,
    },
    include: {
      staff: true,
    },
  });

  if (!attendance) throw new Error("Attendance not found");

  const dateString = attendance.date.toISOString().split("T")[0];
  const actualIn = new Date(`${dateString}T${actualInTime}:00`);

  const actualOut = new Date(`${dateString}T${actualOutTime}:00`);

  const staff = attendance.staff;

  if (!staff.salary || !staff.workingMinutesPerDay)
    throw new Error("Staff salary or working time not configured");

  const calc = calculateStaffAttendance({
    shiftStartTime: attendance.shiftStartTime,
    shiftEndTime: attendance.shiftEndTime,
    actualInTime: actualIn,
    actualOutTime: actualOut,
    monthlySalary: staff.salary,
    workingMinutesPerDay: staff.workingMinutesPerDay,
    status,
  });

  let late = calc.isLate;
  let totalPenalties = Math.floor(calc.totalPenalty);

  // The admin can untick "late" to waive the fixed late penalty. Only the fixed penalty that really was in the
  // calculation is removed (nothing for an on-time day or a leave day), and the total never goes below 0.
  // If isLate is not sent at all, nothing is waived.
  const waiveLate = isLate === false || isLate === "false";
  if (waiveLate) {
    late = false;
    totalPenalties = Math.max(0, Math.floor(calc.totalPenalty - calc.fixedPenalty));
  }

  return await prisma.staffAttendance.update({
    where: {
      id: attendanceId,
    },
    data: {
      actualInTime: actualIn,
      actualOutTime: actualOut,

      isLate: late,
      lateMinutes: Math.floor(calc.lateMinutes),
      status: status,

      extraPenalty: Math.floor(calc.extraPenalty),
      totalPenalty: totalPenalties,

      overtimeMinutes: Math.floor(calc.overtimeMinutes),
      overtimePay: Math.floor(calc.overtimePay),
    },
  });
};

const fetchAttendance = async (attendanceId) => {
  const attendance = await prisma.staffAttendance.findUnique({
    where: {
      id: attendanceId,
    },
    include: {
      staff: {
        select: {
          name: true,
          id: true,
          role: true,
          salary: true,
          workingMinutesPerDay: true,
        },
      },
      branch: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  if (!attendance) throw new Error("Attendance not found");

  return attendance;
};

const deleteStaffAttendance = async (attendanceId) => {
  const attendance = await prisma.staffAttendance.findUnique({
    where: {
      id: Number(attendanceId),
    },
  });

  if (!attendance) {
    throw new Error("Staff attendance not found");
  }

  await prisma.staffAttendance.delete({
    where: {
      id: Number(attendanceId),
    },
  });

  return {
    success: true,
    message: "Staff attendance deleted successfully",
  };
};

module.exports = {
  markStaffAttendance,
  getStaffMonthlyReport,
  getStaffMonthlySalarySummary,
  updateAttendanceService,
  fetchAttendance,
  deleteStaffAttendance,
};
