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
  // Changing the faculty of a lecture that already has attendance would move its past attendance and salary
  // to the new faculty. That must go through "Change Faculty", which keeps the past with the old faculty.
  if (facultyId !== undefined && facultyId !== null) {
    const current = await prisma.lectureSchedule.findUnique({
      where: { id },
      select: { facultyId: true, _count: { select: { attendance: true } } },
    });
    if (current && current.facultyId !== Number(facultyId) && current._count.attendance > 0) {
      throw new Error(
        "This lecture already has attendance, so its faculty cannot be changed here. Use \"Change Faculty\" instead.",
      );
    }
  }

  // A lecture's subject always belongs to its batch. Moving a lecture to another batch is only allowed while
  // it has no attendance (otherwise its past would change branch/course), and the faculty must teach in that branch.
  if ((batchId !== undefined && batchId !== null) || (subjectId !== undefined && subjectId !== null)) {
    const current = await prisma.lectureSchedule.findUnique({
      where: { id },
      select: {
        batchId: true,
        subjectId: true,
        facultyId: true,
        batch: { select: { course: { select: { branchId: true } } } },
        _count: { select: { attendance: true } },
      },
    });
    if (current) {
      const targetBatchId = batchId !== undefined && batchId !== null ? Number(batchId) : current.batchId;
      const targetSubjectId = subjectId !== undefined && subjectId !== null ? Number(subjectId) : current.subjectId;
      const subject = await prisma.subject.findUnique({ where: { id: targetSubjectId }, select: { batchId: true } });
      if (!subject || subject.batchId !== targetBatchId) {
        throw new Error("The subject does not belong to the chosen batch. Please choose the subject again.");
      }
      if (targetBatchId !== current.batchId) {
        if (current._count.attendance > 0) {
          throw new Error("This lecture already has attendance, so it cannot be moved to another batch.");
        }
        const newBatch = await prisma.batch.findUnique({
          where: { id: targetBatchId },
          select: { course: { select: { branchId: true } } },
        });
        if (!newBatch) throw new Error("Batch not found");
        const branchId = newBatch.course.branchId;
        if (branchId !== current.batch.course.branchId) {
          const teaches = await prisma.facultyBranch.findFirst({
            where: { facultyId: current.facultyId, branchId },
            select: { id: true },
          });
          if (!teaches) throw new Error("This faculty does not teach in that branch. Use Change Faculty first.");
        }
      }
    }
  }

  return await prisma.lectureSchedule.update({
    where: { id },
    data: {
      facultyId: facultyId !== undefined && facultyId !== null ? Number(facultyId) : undefined,
      subjectId: subjectId !== undefined && subjectId !== null ? Number(subjectId) : undefined,
      batchId: batchId !== undefined && batchId !== null ? Number(batchId) : undefined,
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

  await prisma.facultyDaySchedule.updateMany({
    where: { lectureId: oldLecture.id, date: { gte: new Date(String(startDate).slice(0, 10)) } },
    data: { lectureId: newLecture.id },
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
      batch: { select: { name: true, courseId: true, course: { select: { branchId: true } } } },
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

// ---------- change faculty ----------
// The old faculty keeps everything already conducted (attendance, payout, count). The lecture continues for the
// new faculty from `fromDate` with the lectures that are still left (total - conducted).
//   - old schedule: completed the day before `fromDate`, its total becomes what was conducted
//   - new schedule: new faculty, same subject/batch/time, starts on `fromDate`, total = remaining
// With applyToAllBatches, the same is done for every running lecture of the same course and subject name
// that has the same current faculty (e.g. Morning, Afternoon and Evening batches).
const changeLectureFaculty = async (
  userId,
  lectureId,
  { newFacultyId, fromDate, applyToAllBatches = false, preview = false },
) => {
  const { me, lecture } = await loadLectureForAdmin(userId, lectureId);

  const facultyId = Number(newFacultyId);
  if (!facultyId) throw new HttpError(400, "Please choose the new faculty");
  if (lecture.completedAt) throw new HttpError(400, "This lecture is already completed. Reopen it first.");
  if (lecture.facultyId === facultyId) throw new HttpError(400, "This lecture is already with that faculty");

  const day = String(fromDate || "").slice(0, 10);
  const from = new Date(`${day}T00:00:00.000Z`);
  if (!day || Number.isNaN(from.getTime())) throw new HttpError(400, "Please choose the date from which the new faculty starts");

  const newFaculty = await prisma.user.findUnique({
    where: { id: facultyId },
    select: { id: true, name: true, role: true, isActive: true, facultyBranches: { select: { branchId: true } } },
  });
  if (!newFaculty || newFaculty.role !== "FACULTY" || !newFaculty.isActive) {
    throw new HttpError(400, "The selected faculty is not valid");
  }

  const branchId = lecture.batch.course.branchId;
  if (!newFaculty.facultyBranches.some((fb) => fb.branchId === branchId)) {
    throw new HttpError(400, `${newFaculty.name} is not assigned to this branch`);
  }

  // which lectures to change
  let targets = [lecture];
  if (applyToAllBatches) {
    const siblings = await prisma.lectureSchedule.findMany({
      where: {
        facultyId: lecture.facultyId,
        completedAt: null,
        id: { not: lecture.id },
        subject: { name: lecture.subject.name },
        batch: { courseId: lecture.batch.courseId },
      },
      include: {
        subject: { select: { name: true } },
        faculty: { select: { name: true } },
        batch: { select: { name: true, course: { select: { branchId: true } } } },
      },
      orderBy: { startTime: "asc" },
    });
    targets = [lecture, ...siblings];
  }

  // work out what will happen to each one
  const plan = [];
  for (const t of targets) {
    const rows = await prisma.lectureAttendance.findMany({
      where: { lectureId: t.id },
      select: { date: true, status: true },
    });
    const conducted = rows.filter((r) => r.status === "CONDUCTED").length;
    const start = new Date(`${new Date(t.StartDate).toISOString().slice(0, 10)}T00:00:00.000Z`);
    const label = `${t.subject.name} (${t.batch.name})`;

    if (rows.some((r) => new Date(r.date) >= from)) {
      throw new HttpError(
        400,
        `${label}: attendance is already marked on or after ${day}. Choose a later From Date.`,
      );
    }

    // nothing recorded yet: simply give the lecture to the new faculty
    if (rows.length === 0) {
      plan.push({ lecture: t, mode: "REASSIGN", conducted: 0, remaining: t.TotalScheduled, label });
      continue;
    }

    if (from <= start) {
      throw new HttpError(400, `${label}: the From Date must be after its start date (${start.toISOString().slice(0, 10)})`);
    }
    const remaining = t.TotalScheduled == null ? null : t.TotalScheduled - conducted;
    if (remaining !== null && remaining <= 0) {
      throw new HttpError(400, `${label}: all ${t.TotalScheduled} lectures are already conducted, nothing is left to hand over`);
    }
    plan.push({ lecture: t, mode: "SPLIT", conducted, remaining, label });
  }

  const summary = plan.map((p) => ({
    id: p.lecture.id,
    subject: p.lecture.subject.name,
    batch: p.lecture.batch.name,
    fromFaculty: p.lecture.faculty.name,
    toFaculty: newFaculty.name,
    conducted: p.conducted,
    remaining: p.remaining,
    mode: p.mode,
  }));
  if (preview) return { preview: true, items: summary };

  const dayBefore = new Date(from.getTime() - DAY);

  await prisma.$transaction(async (tx) => {
    for (const p of plan) {
      const t = p.lecture;

      if (p.mode === "REASSIGN") {
        await tx.lectureSchedule.update({ where: { id: t.id }, data: { facultyId } });
        await tx.facultyDaySchedule.updateMany({ where: { lectureId: t.id }, data: { facultyId } });
      } else {
        // new schedule keeps the same clock time, moved to the From Date
        const shift = (d) => new Date(from.getTime() + (new Date(d).getTime() % DAY + DAY) % DAY);
        const next = await tx.lectureSchedule.create({
          data: {
            facultyId,
            subjectId: t.subjectId,
            batchId: t.batchId,
            StartDate: from,
            startTime: shift(t.startTime),
            endTime: shift(t.endTime),
            cycleCount: t.cycleCount,
            TotalScheduled: p.remaining,
          },
        });
        // slots from the From Date onwards go with the new faculty
        await tx.facultyDaySchedule.updateMany({
          where: { lectureId: t.id, date: { gte: from } },
          data: { lectureId: next.id, facultyId },
        });
        await tx.lectureSchedule.update({
          where: { id: t.id },
          data: { completedAt: dayBefore, TotalScheduled: p.conducted },
        });
      }

      const mapped = await tx.facultySubject.findUnique({
        where: { facultyId_subjectId: { facultyId, subjectId: t.subjectId } },
      });
      if (!mapped) await tx.facultySubject.create({ data: { facultyId, subjectId: t.subjectId } });
    }
  });

  for (const p of plan) {
    await createAuditLog({
      userId: me.id,
      action: "UPDATE",
      entity: "LectureFacultyChanged",
      entityId: p.lecture.id,
      newData: { fromFacultyId: p.lecture.facultyId, toFacultyId: facultyId, from: day, conducted: p.conducted, remaining: p.remaining },
      description: `${me.name} changed faculty of ${p.label} from ${p.lecture.faculty.name} to ${newFaculty.name} (from ${day})`,
    });
  }

  return { preview: false, items: summary };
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
  changeLectureFaculty,
  deleteFacultyAttendance,
};
