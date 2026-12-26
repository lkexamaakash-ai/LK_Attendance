const { prisma } = require("../../config/db");

const createSubject = async (name, batchId) => {
  // prevent duplicate subject in same batch
  const exists = await prisma.subject.findFirst({
    where: {
      name,
      batchId,
    },
  });

  if (exists) {
    throw new Error("Subject already exists in this batch");
  }

  return prisma.subject.create({
    data: {
      name,
      batchId,
    },
    include: {
      batch: {
        include: {
          course: {
            include:{
              branch:true
            }
          },
        },
      },
    },
  });
};

const getAllSubjects = async () => {
  return prisma.subject.findMany({
    orderBy: { name: "asc" },
    include: {
      batch: {
        include: {
          course: {
            include:{
              branch:true
            }
          },
        },
      },
      lectureSchedules:{
        include:{
          attendance:true
        }
      },
      facultySubjects: {
        include: {
          faculty: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      },
    },
  });
};

const mapFacultyToSubject = async ({ facultyId, subjectId, branchId }) => {
  const existing = await prisma.facultySubject.findUnique({
    where: {
      facultyId_subjectId_branchId: {
        facultyId,
        subjectId,
        branchId,
      },
    },
  });

  if (existing) {
    throw new Error("Faculty already assigned to this subject");
  }

  return prisma.facultySubject.create({
    data: {
      facultyId,
      subjectId,
      branchId,
    },
  });
};

const getSubjectByFaculty = async (facultyId) => {
  return prisma.facultySubject.findMany({
    where: { facultyId },
    include: {
      subject: {
        include: {
          batch: {
            include: {
              branch: true,
            },
          },
        },
      },
    },
  });
};

// name and faculty of a subject (a branch admin: own branch only)
const updateSubject = async (userId, id, { name, facultyId }) => {
  const user = await prisma.user.findUnique({ where: { id: Number(userId) }, select: { role: true, branchId: true } });
  const subject = await prisma.subject.findUnique({
    where: { id },
    include: { batch: { include: { course: true } } },
  });
  if (!subject) throw new Error("Subject not found");
  const branchId = subject.batch.course.branchId;
  if (user?.role === "BRANCH_ADMIN" && user.branchId !== branchId) {
    throw new Error("You can edit subjects of your own branch only");
  }

  const newName = String(name || "").trim();
  if (!newName) throw new Error("Subject name is required");
  const clash = await prisma.subject.findFirst({ where: { name: newName, batchId: subject.batchId, NOT: { id } } });
  if (clash) throw new Error("Subject already exists in this batch");

  const steps = [prisma.subject.update({ where: { id }, data: { name: newName } })];
  if (facultyId !== undefined) {
    steps.push(prisma.facultySubject.deleteMany({ where: { subjectId: id } }));
    if (facultyId) {
      steps.push(prisma.facultySubject.create({ data: { facultyId: Number(facultyId), subjectId: id, branchId } }));
    }
  }
  const [saved] = await prisma.$transaction(steps);
  return saved;
};

const deleteSub = async (id) => {
  return prisma.subject.delete({
    where: { id },
  });
};

module.exports = {
  createSubject,
  getAllSubjects,
  mapFacultyToSubject,
  getSubjectByFaculty,
  deleteSub,
  updateSubject,
};
