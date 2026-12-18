"use client";
import { BookOpen, Building2, CalendarCheck, CalendarDays, CircleCheck, CircleX } from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import StatCard from "../layout/StatCard";
import { DaysHero } from "./StudentProfileView";
import { api, errorText, formatDate } from "./shared";

// Home page of a logged-in student.
const StudentDashboard = () => {
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [batches, setBatches] = useState([]); // own attendance per batch

  useEffect(() => {
    api("get", "students/me")
      .then(({ data }) => setStudent(data.data))
      .catch((err) => toast.error(errorText(err, "Could not load your details")))
      .finally(() => setLoading(false));
    api("get", "studentAttendance/me")
      .then(({ data }) => setBatches(data.data || []))
      .catch(() => {}); // the dashboard still works without it
  }, []);

  if (loading) return <p className="m-6 text-sm text-slate-500">Loading...</p>;
  if (!student) return <p className="m-6 text-sm text-slate-500">We could not find your student profile. Please contact your branch.</p>;

  const enrollments = student.enrollments || [];
  const present = batches.reduce((n, b) => n + b.present, 0);
  const absent = batches.reduce((n, b) => n + b.absent, 0);
  const percent = present + absent ? Math.round((present / (present + absent)) * 1000) / 10 : 0;
  const cur = student.currentEnrollment;
  return (
    <div className="m-2 h-[91%] space-y-4 overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
      <div>
        <h2 className="text-2xl font-semibold text-maroon-800">Welcome, {student.name} 👋</h2>
        <p className="text-sm text-slate-500">Here is a quick look at your courses.</p>
      </div>

      {enrollments.length === 0 ? (
        <DaysHero enrollment={null} />
      ) : (
        enrollments.map((e) => <DaysHero key={e.id} enrollment={e} />)
      )}

      {batches.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard label="My attendance" icon={CalendarCheck} tone={percent >= 75 ? "green" : "gold"}>
              {percent}%
            </StatCard>
            <StatCard label="Present" icon={CircleCheck} tone="green">
              {present}
            </StatCard>
            <StatCard label="Absent" icon={CircleX} tone="red">
              {absent}
            </StatCard>
          </div>
          {batches.length > 1 && (
            <div className="rounded-xl border border-stone-200">
              {batches.map((b) => (
                <div key={b.batchId} className="flex items-center justify-between border-b border-stone-100 px-4 py-2.5 text-sm last:border-b-0">
                  <span className="text-slate-700">
                    {b.course} · {b.batchName}
                  </span>
                  <span className="font-medium text-maroon-800">{b.percentage}%</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label={enrollments.length > 1 ? "Courses" : "Course"} icon={BookOpen}>
          <span className="block whitespace-normal break-words text-lg leading-snug">
            {enrollments.length ? enrollments.map((e) => e.courseName).join(", ") : "-"}
          </span>
        </StatCard>
        <StatCard label={student.branchNames?.length > 1 ? "Branches" : "Branch"} icon={Building2} tone="slate">
          <span className="block whitespace-normal break-words text-lg leading-snug">{student.branchName}</span>
        </StatCard>
        <StatCard label="Valid till" icon={CalendarDays} tone="green">{formatDate(cur?.endDate)}</StatCard>
      </div>
    </div>
  );
};

export default StudentDashboard;
