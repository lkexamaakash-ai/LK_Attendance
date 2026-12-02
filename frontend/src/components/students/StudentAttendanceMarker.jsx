"use client";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Check, ChevronRight, X } from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import { api, errorText, initialsOf } from "./shared";

const todayISO = () => {
  // today's date in India
  const ist = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
};

const timeOf = (iso) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" })
    : "";

// Marks student attendance, batch by batch and lecture by lecture.
// Used by super admin, branch admin and faculty.
const StudentAttendanceMarker = ({ role, onBack }) => {
  const isFaculty = role === "FACULTY";
  const isBranchAdmin = role === "BRANCH_ADMIN";

  const [date, setDate] = useState(todayISO());
  const [lectures, setLectures] = useState([]);
  const [loading, setLoading] = useState(true);

  const [lecture, setLecture] = useState(null); // the lecture being marked
  const [students, setStudents] = useState([]);
  const [marks, setMarks] = useState({}); // studentId -> PRESENT | ABSENT
  const [sheetLoading, setSheetLoading] = useState(false);
  const [alreadyMarked, setAlreadyMarked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [branchSel, setBranchSel] = useState(null); // step 1: the branch chosen (faculty and super admin)
  const [courseSel, setCourseSel] = useState(null); // step 2: the course chosen
  const [batchSel, setBatchSel] = useState(null); // step 3: the batch chosen

  const loadLectures = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api("get", "studentAttendance/lectures", null, { date });
      setLectures(data.data || []);
    } catch (err) {
      toast.error(errorText(err, "Could not load lectures"));
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    if (!lecture) loadLectures();
  }, [loadLectures, lecture]);

  // The day's lectures, grouped step by step: branch -> course -> batch -> lectures.
  // A branch admin has one branch only, so the branch step is skipped for them.
  const branches = useMemo(() => {
    const groups = new Map();
    for (const l of lectures) {
      const key = l.branch?.id ?? 0;
      if (!groups.has(key)) groups.set(key, { id: key, branch: l.branch, lectures: [] });
      groups.get(key).lectures.push(l);
    }
    return [...groups.values()].sort((a, b) => (a.branch?.name || "").localeCompare(b.branch?.name || ""));
  }, [lectures]);

  // someone who works in only one branch goes straight to the courses
  const onlyOneBranch = isBranchAdmin || branches.length <= 1;
  const branch = onlyOneBranch ? branches[0] || null : branches.find((b) => b.id === branchSel) || null;
  const branchLectures = branch ? branch.lectures : lectures;

  const courses = useMemo(() => {
    const groups = new Map();
    for (const l of branchLectures) {
      const key = l.course.id;
      if (!groups.has(key)) groups.set(key, { id: key, course: l.course, branch: l.branch, lectures: [] });
      groups.get(key).lectures.push(l);
    }
    return [...groups.values()].sort((a, b) => a.course.name.localeCompare(b.course.name));
  }, [branchLectures]);

  const course = courses.find((c) => c.id === courseSel) || null;

  const batches = useMemo(() => {
    if (!course) return [];
    const groups = new Map();
    for (const l of course.lectures) {
      if (!groups.has(l.batch.id)) groups.set(l.batch.id, { id: l.batch.id, batch: l.batch, lectures: [] });
      groups.get(l.batch.id).lectures.push(l);
    }
    return [...groups.values()].sort((a, b) => a.batch.name.localeCompare(b.batch.name));
  }, [course]);

  const batch = batches.find((b) => b.id === batchSel) || null;

  const markedIn = (list) => list.filter((l) => l.markedCount > 0).length;
  const resetSteps = () => {
    setBranchSel(null);
    setCourseSel(null);
    setBatchSel(null);
  };

  const openLecture = async (l) => {
    try {
      setSheetLoading(true);
      setLecture(l);
      const { data } = await api("get", "studentAttendance/sheet", null, { lectureId: l.id, date });
      const sheet = data.data;
      setStudents(sheet.students);
      setAlreadyMarked(sheet.alreadyMarked);
      // new sheet: everyone present by default; saved sheet: show what was saved
      const initial = {};
      for (const s of sheet.students) initial[s.id] = s.status || "PRESENT";
      setMarks(initial);
    } catch (err) {
      toast.error(errorText(err, "Could not load students"));
      setLecture(null);
    } finally {
      setSheetLoading(false);
    }
  };

  const toggle = (id) => setMarks((m) => ({ ...m, [id]: m[id] === "PRESENT" ? "ABSENT" : "PRESENT" }));
  const setAll = (status) => setMarks(Object.fromEntries(students.map((s) => [s.id, status])));

  const presentCount = students.filter((s) => marks[s.id] === "PRESENT").length;

  const save = async () => {
    try {
      setSaving(true);
      await api("post", "studentAttendance", {
        lectureId: lecture.id,
        date,
        records: students.map((s) => ({ studentId: s.id, status: marks[s.id] })),
      });
      toast.success("Attendance saved");
      setLecture(null);
    } catch (err) {
      toast.error(errorText(err, "Could not save attendance"));
    } finally {
      setSaving(false);
    }
  };

  // ---------- sheet view ----------
  if (lecture) {
    return (
      <div className="m-2 h-[91%] space-y-4 overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
        <button
          onClick={() => setLecture(null)}
          className="flex items-center gap-1 text-sm font-medium text-maroon-700 hover:underline"
        >
          <ArrowLeft className="size-4" /> Back to lectures
        </button>

        <div>
          <h2 className="text-xl font-semibold text-maroon-800">{lecture.batch.name}</h2>
          <p className="text-sm text-slate-500">
            {lecture.subject?.name} · {timeOf(lecture.startTime)} - {timeOf(lecture.endTime)} · {date}
            {alreadyMarked && " · already marked (editing)"}
          </p>
        </div>

        {sheetLoading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : students.length === 0 ? (
          <EmptyState message="No students are enrolled in this batch" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate-600">
                Present {presentCount} / {students.length}
              </span>
              <Button variant="outline" size="sm" onClick={() => setAll("PRESENT")}>
                All present
              </Button>
              <Button variant="outline" size="sm" onClick={() => setAll("ABSENT")}>
                All absent
              </Button>
            </div>

            <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
              {students.map((s) => {
                const present = marks[s.id] === "PRESENT";
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-maroon-50 text-sm font-semibold text-maroon-700">
                        {initialsOf(s.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800">{s.name}</p>
                        <p className="text-xs text-slate-500">{s.phoneNumber}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => toggle(s.id)}
                      className={`flex w-28 shrink-0 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium transition ${
                        present ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                      }`}
                    >
                      {present ? <Check className="size-4" /> : <X className="size-4" />}
                      {present ? "Present" : "Absent"}
                    </button>
                  </li>
                );
              })}
            </ul>

            <Button onClick={save} disabled={saving} className="w-full sm:w-auto">
              {saving ? "Saving..." : alreadyMarked ? "Update attendance" : "Save attendance"}
            </Button>
          </>
        )}
      </div>
    );
  }

  // ---------- lecture list view ----------
  return (
    <div className="m-2 h-[91%] space-y-4 overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
      {onBack && (
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-sm font-medium text-maroon-700 hover:underline"
        >
          <ArrowLeft className="size-4" /> Back to Attendance
        </button>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm text-slate-600">
          Date
          <input
            type="date"
            value={date}
            max={todayISO()}
            min={isFaculty ? todayISO() : undefined}
            onChange={(e) => {
              if (!e.target.value) return;
              setDate(e.target.value);
              resetSteps();
            }}
            className="mt-1 block rounded-md border border-stone-300 px-3 py-2 text-sm"
          />
        </label>
      </div>
      {isFaculty && <p className="text-xs text-slate-500">Faculty can mark today only. Past dates are edited by the branch admin.</p>}

      {loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : courses.length === 0 ? (
        <EmptyState message="No lectures on this date" />
      ) : (
        <>
          {/* where you are: Courses > Course > Batch */}
          <nav className="flex flex-wrap items-center gap-1 text-sm">
            {!onlyOneBranch ? (
              <button
                onClick={resetSteps}
                className={`cursor-pointer ${branch ? "text-maroon-700 hover:underline" : "font-semibold text-maroon-800"}`}
              >
                Branches
              </button>
            ) : (
              <button
                onClick={resetSteps}
                className={`cursor-pointer ${course ? "text-maroon-700 hover:underline" : "font-semibold text-maroon-800"}`}
              >
                {branch?.branch?.name && !isBranchAdmin ? `${branch.branch.name} courses` : "Courses"}
              </button>
            )}
            {!onlyOneBranch && branch && (
              <>
                <ChevronRight className="size-4 text-slate-400" />
                <button
                  onClick={() => {
                    setCourseSel(null);
                    setBatchSel(null);
                  }}
                  className={`cursor-pointer ${course ? "text-maroon-700 hover:underline" : "font-semibold text-maroon-800"}`}
                >
                  {branch.branch?.name}
                </button>
              </>
            )}
            {course && (
              <>
                <ChevronRight className="size-4 text-slate-400" />
                <button
                  onClick={() => setBatchSel(null)}
                  className={`cursor-pointer ${batch ? "text-maroon-700 hover:underline" : "font-semibold text-maroon-800"}`}
                >
                  {course.course.name}
                </button>
              </>
            )}
            {batch && (
              <>
                <ChevronRight className="size-4 text-slate-400" />
                <span className="font-semibold text-maroon-800">{batch.batch.name}</span>
              </>
            )}
          </nav>

          {!onlyOneBranch && !branch ? (
            <>
              <p className="text-sm text-slate-600">Choose a branch</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {branches.map((b) => {
                  const done = markedIn(b.lectures);
                  return (
                    <button
                      key={b.id}
                      onClick={() => setBranchSel(b.id)}
                      className="cursor-pointer rounded-xl border border-stone-200 p-4 text-left transition hover:border-maroon-300 hover:bg-maroon-50/40"
                    >
                      <p className="font-semibold text-maroon-800">{b.branch?.name}</p>
                      <p className="mt-2 text-xs text-slate-500">
                        {new Set(b.lectures.map((l) => l.course.id)).size} course
                        {new Set(b.lectures.map((l) => l.course.id)).size === 1 ? "" : "s"} · {b.lectures.length} lecture
                        {b.lectures.length === 1 ? "" : "s"} ·{" "}
                        <span className={done === b.lectures.length ? "font-medium text-green-700" : ""}>{done} marked</span>
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          ) : !course ? (
            <>
              <p className="text-sm text-slate-600">Choose a course</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {courses.map((c) => {
                  const done = markedIn(c.lectures);
                  return (
                    <button
                      key={c.id}
                      onClick={() => setCourseSel(c.id)}
                      className="cursor-pointer rounded-xl border border-stone-200 p-4 text-left transition hover:border-maroon-300 hover:bg-maroon-50/40"
                    >
                      <p className="font-semibold text-maroon-800">{c.course.name}</p>
                      <p className="mt-2 text-xs text-slate-500">
                        {c.lectures.length} lecture{c.lectures.length === 1 ? "" : "s"} ·{" "}
                        <span className={done === c.lectures.length ? "font-medium text-green-700" : ""}>{done} marked</span>
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          ) : !batch ? (
            <>
              <p className="text-sm text-slate-600">Choose a batch of {course.course.name}</p>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {batches.map((b) => {
                  const done = markedIn(b.lectures);
                  const students = Math.max(...b.lectures.map((l) => l.studentCount));
                  return (
                    <button
                      key={b.id}
                      onClick={() => setBatchSel(b.id)}
                      className="cursor-pointer rounded-xl border border-stone-200 p-4 text-left transition hover:border-maroon-300 hover:bg-maroon-50/40"
                    >
                      <p className="font-semibold text-maroon-800">{b.batch.name}</p>
                      <p className="mt-2 text-xs text-slate-500">
                        {b.lectures.length} lecture{b.lectures.length === 1 ? "" : "s"} · {students} students ·{" "}
                        <span className={done === b.lectures.length ? "font-medium text-green-700" : ""}>{done} marked</span>
                      </p>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
              {batch.lectures.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div>
                    <p className="font-medium text-slate-800">{l.subject?.name}</p>
                    <p className="text-xs text-slate-500">
                      {timeOf(l.startTime)} - {timeOf(l.endTime)} · {l.faculty?.name} · {l.studentCount} students
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {l.markedCount > 0 && (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Marked</span>
                    )}
                    <Button size="sm" onClick={() => openLecture(l)}>
                      {l.markedCount > 0 ? "Edit" : "Mark"}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
};

export default StudentAttendanceMarker;
