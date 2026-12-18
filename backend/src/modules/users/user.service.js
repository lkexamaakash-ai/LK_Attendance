const { prisma } = require("../../config/db");

const assignUserToBranch = async (userId, branchId, currentUser) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new Error("User not found");
  }

  if (currentUser.role === "BRANCH_ADMIN") {
    if (branchId !== currentUser.branchId) {
      throw new Error("You can assign users only to your branch");
    }
    if (user.role === "SUPER_ADMIN") {
      throw new Error("Not allowed");
    }
  }

  return await prisma.user.update({
    where: { id: userId },
    data: { branchId },
  });
};

const bulkAssignUsersToBranch = async (userIds, branchId, currentUser) => {
  const updated = [];
  const errors = [];

  for (const id of userIds) {
    try {
      const user = await assignUserToBranch(id, branchId, currentUser);
      updated.push(user.id);
    } catch (err) {
      errors.push({ userId: id, message: err.message });
    }
  }

  return { updated, errors };
};

const getUsersByBranch = async (branchId, currentUser) => {
  if (
    currentUser.role === "BRANCH_ADMIN" &&
    currentUser.branchId !== branchId
  ) {
    throw new Error("Access Denied");
  }

  return await prisma.user.findMany({
    where: { branchId },
    select: {
      id: true,
      name: true,
      phoneNumber: true,
      role: true,
      branchId: true,
      createdAt: true,
    },
  });
};

// Super admin: every user. Branch admin: only the users of their own branch. Nobody else.
const getAllUser = async (tokenUser) => {
  // role and branch are read fresh from the database, not from the login token
  const currentUser = tokenUser
    ? await prisma.user.findUnique({
        where: { id: Number(tokenUser.id) },
        select: { role: true, branchId: true, isActive: true },
      })
    : null;
  if (!currentUser || !currentUser.isActive || !["SUPER_ADMIN", "BRANCH_ADMIN"].includes(currentUser.role)) {
    throw new Error("Access Denied");
  }
  const where = { role: { not: "STUDENT" } };
  // a faculty can teach in several branches: a branch admin sees only the lectures held in their own branch
  let lecturesWhere;
  if (currentUser.role === "BRANCH_ADMIN") {
    if (!currentUser.branchId) throw new Error("No branch is assigned to you");
    where.OR = [{ branchId: currentUser.branchId }, { facultyBranches: { some: { branchId: currentUser.branchId } } }];
    lecturesWhere = { batch: { course: { branchId: currentUser.branchId } } };
  }
  return await prisma.user.findMany({
    where,
    select: {
      id: true,
      name: true,
      phoneNumber: true,
      role: true,
      createdAt: true,
      branchId: true,
      branch: {
        include: {
          users: { select: { id: true, name: true, phoneNumber: true, role: true, branchId: true, isActive: true } },
        },
      },
      facultySubjects: {
        include: {
          subject: true,
        },
      },
      facultyBranches: {
        include: {
          branch: true,
        },
      },

      shiftStartTime: true,
      shiftEndTime: true,
      lectures: {
        where: lecturesWhere,
        include: {
          attendance: true,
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
      staffAttendances: true,
      salary: true,
      facultyType: true,
      lectureRate: true,
      workingMinutesPerDay: true,
      isActive: true,
    },
  });
};

const makeBrancheAdmin = async (userId, branchId) => {
  // 1️⃣ Branch fetch karo
  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
  });

  console.log(branch);
  if (!branch) {
    throw new Error("Branch not found");
  }

  console.log(branch.userId);
  // 2️⃣ Agar branch pe pehle se admin hai → usko revert karo
  if (branch.userId) {
    console.log("Branch user", branch.userId);
    const oldAdmin = await prisma.user.findUnique({
      where: { id: branch.userId },
      select: {
        previousRole: true,
      },
    });

    const restoreRole = oldAdmin?.previousRole || "STAFF";

    await prisma.user.update({
      where: { id: branch.userId }, // ✅ FIXED
      data: {
        role: restoreRole,
        previousRole: null,
      },
    });
  }

  // 3️⃣ New user fetch
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });
  console.log("user", user);

  if (!user) {
    throw new Error("User not found");
  }

  if (user.role === "SUPER_ADMIN") {
    throw new Error("Cannot change super admin role");
  }

  // 4️⃣ New admin bana do
  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      role: "BRANCH_ADMIN",
      previousRole: user.role,
      branchId,
    },
  });

  console.log("Updated User", updatedUser);

  // 5️⃣ Branch ko naye admin se link karo
  const newAdmin = await prisma.branch.update({
    where: { id: branchId },
    data: {
      userId: userId,
    },
  });
  console.log("New Admin", newAdmin);

  return updatedUser;
};

const updateUser = async (
  id,
  name,
  phoneNumber,
  role,
  branchId,
  salary,
  shiftStartTime,
  shiftEndTime,
  facultyType,
  branchIds,
) => {
  console.log({
    id,
    role,
    branchId,
    branchIds,
  });
  if (role === "STAFF") {
    const today = new Date().toISOString().split("T")[0];

    const shiftStart = new Date(`${today}T${shiftStartTime}`);
    const shiftEnd = new Date(`${today}T${shiftEndTime}`);

    const workingMinutesPerDay = Math.floor(
      (shiftEnd - shiftStart) / (1000 * 60),
    );

    return await prisma.user.update({
      where: { id },
      data: {
        name,
        phoneNumber,
        role,
        branchId: Number(branchId),
        shiftStartTime: shiftStart,
        shiftEndTime: shiftEnd,
        salary: Number(salary),
        workingMinutesPerDay: workingMinutesPerDay,
      },
    });
  } else {
    if (facultyType === "SALARY_BASED") {
      const today = new Date().toISOString().split("T")[0];

      const shiftStart = new Date(`${today}T${shiftStartTime}`);
      const shiftEnd = new Date(`${today}T${shiftEndTime}`);

      const workingMinutesPerDay = Math.floor(
        (shiftEnd - shiftStart) / (1000 * 60),
      );

      const user = await prisma.user.update({
        where: { id },
        data: {
          name,
          phoneNumber,
          role,
          branchId: null,
          salary: Number(salary),
          shiftEndTime: shiftEnd,
          shiftStartTime: shiftStart,
          workingMinutesPerDay: workingMinutesPerDay,
        },
      });
      await prisma.facultyBranch.deleteMany({
        where: {
          facultyId: id,
        },
      });

      await prisma.facultyBranch.createMany({
        data: branchIds.map((branchId) => ({
          facultyId: id,
          branchId: Number(branchId),
        })),
        skipDuplicates: true,
      });

      return user;
    } else {
      const user = await prisma.user.update({
        where: { id },
        data: {
          name,
          phoneNumber,
          role,
          branchId: null,
          lectureRate: Number(salary),
        },
      });

      await prisma.facultyBranch.deleteMany({
        where: {
          facultyId: id,
        },
      });

      await prisma.facultyBranch.createMany({
        data: branchIds.map((branchId) => ({
          facultyId: id,
          branchId: Number(branchId),
        })),
        skipDuplicates: true,
      });

      return user;
    }
  }
};

const deleteUser = async (id) => {
  return await prisma.user.update({
    where: {
      id: id,
    },
    data: {
      isActive: false,
    },
  });
};

// "Today" and "this week" (Monday to Sunday) in Indian time, for the dashboards.
const istDay = () => {
  const IST = 5.5 * 60 * 60 * 1000;
  const DAY = 24 * 60 * 60 * 1000;
  const ist = new Date(Date.now() + IST);
  const todayDate = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate())); // today as a date
  const dayStart = new Date(todayDate.getTime() - IST); // the instant today starts in India
  const dayEnd = new Date(dayStart.getTime() + DAY);
  const weekStart = new Date(todayDate.getTime() - ((ist.getUTCDay() + 6) % 7) * DAY); // Monday
  const weekEnd = new Date(weekStart.getTime() + 6 * DAY);
  const iso = (dt) => dt.toISOString().slice(0, 10);
  return { todayDate, dayStart, dayEnd, weekStart, weekEnd, iso };
};

// Light summary for the super admin dashboard: counts, today's lectures, this week's tests and a branch-wise table.
const dashboardSummary = async () => {
  const { todayDate, dayStart, dayEnd, weekStart, weekEnd, iso } = istDay();

  const branches = await prisma.branch.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });

  const [faculty, staff, students, byStatus, weekTests, perBranch] = await Promise.all([
    prisma.user.count({ where: { role: "FACULTY", isActive: true } }),
    prisma.user.count({ where: { role: "STAFF", isActive: true } }),
    prisma.student.count({ where: { user: { isActive: true } } }),
    prisma.lectureAttendance.groupBy({
      by: ["status"],
      where: { date: { gte: dayStart, lt: dayEnd } },
      _count: { _all: true },
    }),
    prisma.weeklyTest.count({ where: { testDate: { gte: weekStart, lte: weekEnd } } }),
    Promise.all(
      branches.map(async (b) => {
        const [studentCount, facultyCount, staffCount] = await Promise.all([
          prisma.student.count({
            where: {
              user: { isActive: true },
              OR: [{ branchId: b.id }, { enrollments: { some: { course: { branchId: b.id } } } }],
            },
          }),
          prisma.user.count({
            where: {
              role: "FACULTY",
              isActive: true,
              OR: [{ branchId: b.id }, { facultyBranches: { some: { branchId: b.id } } }],
            },
          }),
          prisma.user.count({ where: { role: "STAFF", isActive: true, branchId: b.id } }),
        ]);
        return { id: b.id, name: b.name, students: studentCount, faculty: facultyCount, staff: staffCount };
      }),
    ),
  ]);

  const status = Object.fromEntries(byStatus.map((r) => [r.status, r._count._all]));
  return {
    counts: { branches: branches.length, faculty, staff, students },
    today: {
      date: iso(todayDate),
      conducted: status.CONDUCTED || 0,
      cancelled: status.CANCELLED || 0,
      preCancelled: status.MISSED || 0,
    },
    week: { from: iso(weekStart), to: iso(weekEnd), tests: weekTests },
    branches: perBranch,
  };
};

// Light summary for a branch admin's dashboard: own branch only.
const branchDashboardSummary = async (userId) => {
  const me = await prisma.user.findUnique({ where: { id: Number(userId) }, select: { branchId: true, role: true } });
  if (!me || me.role !== "BRANCH_ADMIN") throw new Error("Access Denied");
  if (!me.branchId) throw new Error("No branch is assigned to you");
  const branchId = me.branchId;
  const { todayDate, dayStart, dayEnd, weekStart, weekEnd, iso } = istDay();

  const lectureOfBranch = { lecture: { batch: { course: { branchId } } } };
  const [branch, faculty, staff, students, batches, byStatus, staffToday, weekTests, courses] = await Promise.all([
    prisma.branch.findUnique({ where: { id: branchId }, select: { id: true, name: true } }),
    prisma.user.count({
      where: {
        role: "FACULTY",
        isActive: true,
        OR: [{ branchId }, { facultyBranches: { some: { branchId } } }],
      },
    }),
    prisma.user.count({ where: { role: "STAFF", isActive: true, branchId } }),
    prisma.student.count({
      where: {
        user: { isActive: true },
        OR: [{ branchId }, { enrollments: { some: { course: { branchId } } } }],
      },
    }),
    prisma.batch.count({ where: { course: { branchId } } }),
    prisma.lectureAttendance.groupBy({
      by: ["status"],
      where: { date: { gte: dayStart, lt: dayEnd }, ...lectureOfBranch },
      _count: { _all: true },
    }),
    prisma.staffAttendance.groupBy({
      by: ["status"],
      where: { branchId, date: { gte: dayStart, lt: dayEnd } },
      _count: { _all: true },
    }),
    prisma.weeklyTest.count({ where: { course: { branchId }, testDate: { gte: weekStart, lte: weekEnd } } }),
    prisma.course.findMany({
      where: { branchId },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        _count: { select: { batches: true } },
        enrollments: { where: { student: { user: { isActive: true } } }, select: { studentId: true } },
      },
    }),
  ]);

  const lec = Object.fromEntries(byStatus.map((r) => [r.status, r._count._all]));
  const st = Object.fromEntries(staffToday.map((r) => [r.status, r._count._all]));
  const present = st.PRESENT || 0;
  const onLeave = st.ONLEAVE || 0;
  return {
    branch,
    counts: { faculty, staff, students, batches },
    today: {
      date: iso(todayDate),
      conducted: lec.CONDUCTED || 0,
      cancelled: lec.CANCELLED || 0,
      preCancelled: lec.MISSED || 0,
      staffPresent: present,
      staffOnLeave: onLeave,
      staffNotMarked: Math.max(staff - present - onLeave, 0),
    },
    week: { from: iso(weekStart), to: iso(weekEnd), tests: weekTests },
    courses: courses.map((c) => ({
      id: c.id,
      name: c.name,
      batches: c._count.batches,
      students: new Set(c.enrollments.map((e) => e.studentId)).size,
    })),
  };
};

const branchDashboard = async () => {
  const branch = await prisma.branch.findMany({
    include: {
      courses: {
        include: {
          batches: {
            include: {
              lectureSchedules: {
                include: {
                  subject: true,
                },
              },
            },
          },
        },
      },
      users: {
        select: {
          id: true,
          name: true,
          phoneNumber: true,
          createdAt: true,
          branch: true,
          branchId: true,
          facultyType: true,
          lectureRate: true,
          salary: true,
          staffAttendances: true,
          previousRole: true,
          role: true,
          shiftEndTime: true,
          shiftStartTime: true,
          workingMinutesPerDay: true,
        },
      },
      staffAttendances: true,
    },
  });

  const faculty = await prisma.user.findMany({
    where: { role: { not: "STUDENT" } },
    include: {
      facultySubjects: {
        include: { subject: true },
      },
      lectures: {
        include: { attendance: true, batch: true },
      },
      branch: true,
      staffAttendances: true,
      facultyBranches: true,
    },
  });

  const lectures = await prisma.lectureSchedule.findMany({
    include: {
      faculty: true,
      subject: true,
      batch: {
        include: {
          course: true,
        },
      },
      attendance: true,
    },
  });

  const batch = await prisma.batch.findMany({
    include: {
      course: true,
      lectureSchedules: true,
      subjects: true,
    },
  });

  return {
    branch,
    faculty,
    lectures,
    batch,
  };
};

const userDashboard = async ({ branchId, userId }) => {
  let branch;
  if (branchId) {
    branch = await prisma.branch.findMany({
      where: {
        id: branchId,
      },
      include: {
        courses: {
          include: {
            batches: {
              include: {
                lectureSchedules: {
                  include: {
                    subject: true,
                  },
                },
              },
            },
          },
        },
        users: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            role: true,
            branchId: true,
          },
        },
        staffAttendances: true,
      },
    });
  }

  const faculty = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    include: {
      facultySubjects: {
        include: {
          subject: true,
        },
      },
      lectures: {
        include: {
          attendance: true,
          batch: true,
        },
      },
      branch: true,
      staffAttendances: true,
      facultyBranches: {
        include: {
          branch: true,
        },
      },
    },
  });

  if (!branchId) {
    if (faculty.role === "FACULTY") {
      branch = faculty.facultyBranches.map((fb) => fb.branch);
    } else {
      branch = faculty.branch ? [faculty.branch] : [];
    }
  }

  const branchIds = branchId
    ? [branchId]
    : faculty.role === "FACULTY"
      ? faculty.facultyBranches.map((fb) => fb.branchId)
      : faculty.branchId
        ? [faculty.branchId]
        : [];

  const lectures = await prisma.lectureSchedule.findMany({
    where: {
      facultyId: userId,
      batch: {
        course: {
          branchId: {
            in: branchIds,
          },
        },
      },
    },
    include: {
      faculty: true,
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
      attendance: true,
    },
  });

  // const batch = await prisma.batch.findMany({
  //   where:{
  //     branchId
  //   },
  //   include: {
  //     course: true,
  //     lectureSchedules: true,
  //     subjects: true,
  //   },
  // });

  return {
    branch,
    faculty,
    lectures,
    // batch,
  };
};

const activateUser = async (id) => {
  return await prisma.user.update({
    where: {
      id: id,
    },
    data: {
      isActive: true,
    },
  });
};

// ---------- my own profile (every role except student) ----------
class ProfileError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const profileSelect = {
  id: true,
  name: true,
  phoneNumber: true,
  role: true,
  photoUrl: true,
  email: true,
  address: true,
  dateOfBirth: true,
  joiningDate: true,
  createdAt: true,
  isActive: true,
  facultyType: true,
  shiftStartTime: true,
  shiftEndTime: true,
  branch: { select: { id: true, name: true } },
  facultyBranches: { select: { branch: { select: { id: true, name: true } } } },
  facultySubjects: { select: { subject: { select: { id: true, name: true } } } },
};

const getMyProfile = async (userId) => {
  const user = await prisma.user.findUnique({ where: { id: Number(userId) }, select: profileSelect });
  if (!user) throw new ProfileError(404, "User not found");
  if (user.role === "STUDENT") throw new ProfileError(403, "Students have their own profile page");
  return user;
};

const todayDate = () => {
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
};

// "" or null clears the value, undefined leaves it as it is
const cleanDate = (value, label) => {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.getUTCFullYear() < 1900) throw new ProfileError(400, `${label} is not a valid date`);
  if (d.getTime() > todayDate().getTime()) throw new ProfileError(400, `${label} cannot be in the future`);
  return d;
};

const cleanText = (value, label, max) => {
  if (value === undefined) return undefined;
  const t = String(value ?? "").trim();
  if (t.length > max) throw new ProfileError(400, `${label} is too long`);
  return t === "" ? null : t;
};

const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const updateMyProfile = async (userId, input) => {
  const me = await getMyProfile(userId);
  const data = {};

  if (input.name !== undefined) {
    const name = String(input.name || "").trim();
    if (!name) throw new ProfileError(400, "Name cannot be empty");
    if (name.length > 100) throw new ProfileError(400, "Name is too long");
    data.name = name;
  }

  if (input.phoneNumber !== undefined) {
    const phone = String(input.phoneNumber || "").replace(/\s+/g, "");
    if (!/^\d{10}$/.test(phone)) throw new ProfileError(400, "Phone number must be 10 digits");
    if (phone !== me.phoneNumber) {
      const other = await prisma.user.findUnique({ where: { phoneNumber: phone }, select: { id: true } });
      if (other) throw new ProfileError(409, "This phone number is already registered");
      data.phoneNumber = phone;
    }
  }

  if (input.email !== undefined) {
    const email = cleanText(input.email, "Email", 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ProfileError(400, "Email is not valid");
    data.email = email;
  }
  if (input.address !== undefined) data.address = cleanText(input.address, "Address", 300);

  const dob = cleanDate(input.dateOfBirth, "Date of birth");
  if (dob !== undefined) data.dateOfBirth = dob;
  const joined = cleanDate(input.joiningDate, "Date of joining");
  if (joined !== undefined) data.joiningDate = joined;

  if (input.photoUrl !== undefined) {
    if (input.photoUrl === null || input.photoUrl === "") {
      data.photoUrl = null;
    } else {
      if (typeof input.photoUrl !== "string" || input.photoUrl.length > 150000 || !PHOTO_RE.test(input.photoUrl)) {
        throw new ProfileError(400, "Please choose a smaller JPG, PNG or WebP photo");
      }
      data.photoUrl = input.photoUrl;
    }
  }

  if (Object.keys(data).length === 0) return me;
  return prisma.user.update({ where: { id: me.id }, data, select: profileSelect });
};

module.exports = {
  ProfileError,
  getMyProfile,
  updateMyProfile,
  assignUserToBranch,
  bulkAssignUsersToBranch,
  getUsersByBranch,
  makeBrancheAdmin,
  getAllUser,
  dashboardSummary,
  branchDashboardSummary,
  branchDashboard,
  updateUser,
  deleteUser,
  userDashboard,
  activateUser,
};
