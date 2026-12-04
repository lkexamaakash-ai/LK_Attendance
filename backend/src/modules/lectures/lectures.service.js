const { prisma } = require("../../config/db");
const { createAuditLog } = require("../../utils/auditLogger");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const DAY = 24 * 60 * 60 * 1000;
const todayIST = () => {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
};

const createlectureSchedule = async (
  {
    facultyId,
    subjectId,
    batchId,
    StartDate,
    startTime,
    endTime,
    TotalScheduled,
  },
  currentUser,
) => {
  const startDateTime = new Date(startTime);
  const endDateTime = new Date(endTime);

  if (endDateTime <= startDateTime) {
    throw new Error("End time must be after start time");
  }

  // Only an exact copy of an existing schedule is refused (same faculty, subject, batch, start date and time).
  // A faculty can have several lectures at the same time or on the same day: the schedule is a window of
  // dates, and the days a lecture really happens are decided when its attendance is marked.
  const duplicate = await prisma.lectureSchedule.findFirst({
    where: {
      facultyId,
      subjectId,
      batchId,
      StartDate: new Date(StartDate),
      startTime: startDateTime,
      endTime: endDateTime,
      completedAt: null,
    },
  });

  if (duplicate) {
    throw new Error("This lecture is already scheduled (same faculty, subject, batch, start date and time)");
  }

  // 🔹 Faculty–Subject mapping (batch independent)
  const existingMapping = await prisma.facultySubject.findUnique({
    where: {
      facultyId_subjectId: {
        facultyId,
        subjectId,
      },
    },
  });

  if (!existingMapping) {
    await prisma.facultySubject.create({
      data: { facultyId, subjectId },
    });
  }

  return await prisma.lectureSchedule.create({
    data: {
      facultyId,
      subjectId,
      batchId,
      StartDate: new Date(StartDate),
      startTime: startDateTime,
      endTime: endDateTime,
      TotalScheduled: TotalScheduled ? Number(TotalScheduled) : null,
    },
  });
};

const getLectureByIdAndType = async (id, type, month, year) => {
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59);
  if (type === "LECTURE_BASED") {
    return await prisma.lectureSchedule.findMany({
      where: {
        facultyId: Number(id),
      },
      include: {
        attendance: {
          where: {
            date: {
              gte: start,
              lte: end,
            },
          },
          orderBy: {
            date: "asc",
          },
          include: {
            lecture: {
              include: {
                batch: {
                  select: {
                    name: true,
                    course: {
                      select: {
                        name: true,
                        branch: {
                          select: {
                            name: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        subject: true,
        batch: {
          include: {
            course: true,
          },
        },
        faculty: {
          select: {
            id: true,
            name: true,
            lectureRate: true,
            facultyType: true,
          },
        },
      },
    });
  } else {
    return await prisma.facultyAttendance.findMany({
      where: {
        facultyId: Number(id),
        date: {
          gte: start,
          lte: end,
        },
      },
      include: {
        faculty: true,
        batch: true,
      },
      orderBy: {
        date: "asc", // 🔥 add this
      },
    });
  }
};

const getLecture = async (id) => {
  return await prisma.lectureSchedule.findMany({
    where: {
      facultyId: Number(id),
    },
    include: {
      subject: true,
      attendance: true,

      batch: {
        select: {
          name: true,

          course: {
            select: {
              name: true,

              branch: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  });
};

const getLectureByBranchAndDate = async (batchId, date) => {
  const dayStart = new Date(`${date}T00:00:00`);
  const dayEnd = new Date(`${date}T23:59:59`);

  return await prisma.lectureSchedule.findMany({
    where: {
      batchId,
      StartDate: {
        lte: dayStart,
      },
      // running until it is declared completed (a completed lecture still shows on its completion day)
      OR: [{ completedAt: null }, { completedAt: { gte: new Date(`${date}T00:00:00.000Z`) } }],
    },
    include: {
      faculty: { select: { id: true, name: true } },
      subject: true,
      batch: true,
      attendance: true,
    },
    orderBy: { startTime: "asc" },
  });
};

const getAllLecture = async () => {
  return await prisma.lectureSchedule.findMany({
    orderBy: { id: "desc" },
    include: {
      subject: true,
      faculty: true,
      batch: {
        include: {
          course: {
            include: {
              branch: true,
            },
          },
          lectureSchedules: true,
        },
      },
      attendance: true,
    },
  });
};

const deleteLecture = async (id) => {
  return await prisma.lectureSchedule.delete({
    where: { id },
  });
};

const updateLecture = async (
  id,
  facultyId,
  subjectId,
  batchId,
  StartDate,
  startTime,
  endTime,
  TotalScheduled,
) => {
  return await prisma.lectureSchedule.update({
    where: { id },
    data: {
      facultyId,
      subjectId,
      batchId,
      StartDate: new Date(StartDate),
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      TotalScheduled: TotalScheduled ? Number(TotalScheduled) : null,
    },
  });
};

function mergeDateAndTime(date, time) {
  const d = new Date(date);

  const [hours, minutes] = time.split(":").map(Number);

  d.setHours(hours, minutes, 0, 0);

  return d;
}

const resetLectureCycleService = async ({
  lectureId,
  startDate,
  startTime,
  endTime,
  totalScheduled,
}) => {
  const oldLecture = await prisma.lectureSchedule.findUnique({
    where: {
      id: lectureId,
    },
  });

  if (!oldLecture) {
    throw new Error("Lecture schedule not found");
  }

  const startTimeDate = mergeDateAndTime(startDate, startTime);
  const endTimeDate = mergeDateAndTime(startDate, endTime);

  if (startTimeDate >= endTimeDate) {
    throw new Error("End time must be after start time");
  }

  const subject = await prisma.subject.update({
    where: {
      id: oldLecture.subjectId,
    },
    data: {
      cycleCount: {
        increment: 1,
      },
    },
  });

  const newLecture = await prisma.lectureSchedule.create({
    data: {
      facultyId: oldLecture.facultyId,
      subjectId: oldLecture.subjectId,
      batchId: oldLecture.batchId,

      StartDate: new Date(startDate),

      startTime: startTimeDate,
      endTime: endTimeDate,
      cycleCount: subject.cycleCount,
      TotalScheduled: Number(totalScheduled),
    },
  });

  // the old cycle is finished: complete it the day before the new cycle starts (never before it began)
  if (!oldLecture.completedAt) {
    const dayBefore = new Date(new Date(startDate).getTime() - DAY);
    const oldStart = new Date(oldLecture.StartDate);
    const completedOn = dayBefore < oldStart ? oldStart : dayBefore;
    await prisma.lectureSchedule.update({
      where: { id: oldLecture.id },
      data: { completedAt: new Date(completedOn.toISOString().slice(0, 10)) },
    });
  }

  return newLecture;
};

// ---------- complete / reopen ----------
// Super admin: any lecture. Branch admin: lectures of their own branch.
const loadLectureForAdmin = async (userId, lectureId) => {
  const me = await prisma.user.findUnique({
    where: { id: Number(userId) },
    select: { id: true, name: true, role: true, branchId: true, isActive: true },
  });
  if (!me || !me.isActive || !["SUPER_ADMIN", "BRANCH_ADMIN"].includes(me.role)) {
    throw new HttpError(403, "Access Denied");
  }
  const lecture = await prisma.lectureSchedule.findUnique({
    where: { id: Number(lectureId) },
    include: {
      subject: { select: { name: true } },
      faculty: { select: { name: true } },
      batch: { select: { name: true, course: { select: { branchId: true } } } },
    },
  });
  if (!lecture) throw new HttpError(404, "Lecture not found");
  if (me.role === "BRANCH_ADMIN" && lecture.batch.course.branchId !== me.branchId) {
    throw new HttpError(403, "This lecture belongs to another branch");
  }
  return { me, lecture };
};

// Declares the lecture completed. From the day after this date it no longer appears in attendance lists.
const completeLecture = async (userId, lectureId, date) => {
  const { me, lecture } = await loadLectureForAdmin(userId, lectureId);
  if (lecture.completedAt) throw new HttpError(400, "This lecture is already completed");

  const on = date ? new Date(`${String(date).slice(0, 10)}T00:00:00.000Z`) : todayIST();
  if (Number.isNaN(on.getTime())) throw new HttpError(400, "The completion date is not valid");
  const start = new Date(`${new Date(lecture.StartDate).toISOString().slice(0, 10)}T00:00:00.000Z`);
  if (on < start) throw new HttpError(400, "The completion date cannot be before the start date of the lecture");

  const updated = await prisma.lectureSchedule.update({
    where: { id: lecture.id },
    data: { completedAt: on },
  });
  await createAuditLog({
    userId: me.id,
    action: "UPDATE",
    entity: "LectureCompleted",
    entityId: lecture.id,
    newData: { completedAt: on.toISOString().slice(0, 10) },
    description: `${me.name} marked ${lecture.subject.name} (${lecture.faculty.name}, ${lecture.batch.name}) as completed`,
  });
  return updated;
};

// Undo "completed": the lecture runs again.
const reopenLecture = async (userId, lectureId) => {
  const { me, lecture } = await loadLectureForAdmin(userId, lectureId);
  if (!lecture.completedAt) throw new HttpError(400, "This lecture is not completed");
  const updated = await prisma.lectureSchedule.update({ where: { id: lecture.id }, data: { completedAt: null } });
  await createAuditLog({
    userId: me.id,
    action: "UPDATE",
    entity: "LectureCompleted",
    entityId: lecture.id,
    newData: { completedAt: null },
    description: `${me.name} reopened ${lecture.subject.name} (${lecture.faculty.name}, ${lecture.batch.name})`,
  });
  return updated;
};

const deleteFacultyAttendance = async (id) => {
  const attendance = await prisma.lectureAttendance.findUnique({
    where: {
      id: Number(id),
    },
  });

  if (!attendance) {
    throw new Error("Faculty attendance not found");
  }

  await prisma.lectureAttendance.delete({
    where: {
      id: Number(id),
    },
  });

  return {
    success: true,
    message: "Faculty attendance deleted successfully",
  };
};

module.exports = {
  createlectureSchedule,
  getLectureByBranchAndDate,
  getAllLecture,
  deleteLecture,
  updateLecture,
  getLectureByIdAndType,
  getLecture,
  resetLectureCycleService,
  completeLecture,
  reopenLecture,
  deleteFacultyAttendance,
};
