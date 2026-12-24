"use client";
import {
  Briefcase,
  CalendarX2,
  CircleCheck,
  CircleX,
  ClipboardList,
  GraduationCap,
  Layers,
  Users,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import StatCard from "../layout/StatCard";
import { api, errorText, formatDate } from "../students/shared";
import TodayAttendanceNotice from "./TodayAttendanceNotice";

const Heading = ({ children, note }) => (
  <div className="mb-3 mt-6 flex flex-wrap items-baseline gap-2">
    <h3 className="text-sm font-semibold text-slate-800">{children}</h3>
    {note && <span className="text-xs text-slate-500">{note}</span>}
  </div>
);

// Branch admin dashboard: counts of the branch, today's lectures and staff, this week's tests and a course-wise table.
const Dash = () => {
  const [data, setData] = useState(null);

  useEffect(() => {
    api("get", "users/dashboard/branch-summary")
      .then(({ data: res }) => setData(res.data))
      .catch((err) => toast.error(errorText(err, "Could not load the dashboard")));
  }, []);

  const v = (n) => (data ? n : "-");

  return (
    <div className="m-2 h-[91%] overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
      {data?.branch && <h2 className="mb-4 text-xl font-semibold text-maroon-800">{data.branch.name}</h2>}

      <TodayAttendanceNotice />

      <div className="grid w-full grid-cols-1 content-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Students" icon={Users} tone="slate">
          {v(data?.counts.students)}
        </StatCard>
        <StatCard label="Faculty" icon={GraduationCap}>
          {v(data?.counts.faculty)}
        </StatCard>
        <StatCard label="Staff" icon={Briefcase} tone="gold">
          {v(data?.counts.staff)}
        </StatCard>
        <StatCard label="Batches" icon={Layers} tone="gold">
          {v(data?.counts.batches)}
        </StatCard>
      </div>

      <Heading note={data ? formatDate(data.today.date) : ""}>Lectures today</Heading>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Conducted" icon={CircleCheck} tone="green">
          {v(data?.today.conducted)}
        </StatCard>
        <StatCard label="Cancelled" icon={CircleX} tone="red">
          {v(data?.today.cancelled)}
        </StatCard>
        <StatCard label="Pre-cancelled" icon={CalendarX2} tone="gold">
          {v(data?.today.preCancelled)}
        </StatCard>
      </div>

      <Heading note="Attendance marked today">Staff today</Heading>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Present" icon={CircleCheck} tone="green">
          {v(data?.today.staffPresent)}
        </StatCard>
        <StatCard label="On leave" icon={CalendarX2} tone="gold">
          {v(data?.today.staffOnLeave)}
        </StatCard>
        <StatCard label="Not marked yet" icon={Briefcase} tone="slate">
          {v(data?.today.staffNotMarked)}
        </StatCard>
      </div>

      <Heading note={data ? `${formatDate(data.week.from)} to ${formatDate(data.week.to)}` : ""}>Weekly tests this week</Heading>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tests" icon={ClipboardList}>
          {v(data?.week.tests)}
        </StatCard>
      </div>

      <Heading>Course-wise</Heading>
      <div className="overflow-x-auto rounded-xl border border-stone-200">
        <table className="w-full min-w-[380px] text-left text-sm">
          <thead className="bg-maroon-50 text-maroon-800">
            <tr>
              {["Course", "Batches", "Students"].map((h, i) => (
                <th key={h} className={`px-4 py-2.5 font-semibold ${i ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!data ? (
              <tr>
                <td colSpan={3} className="px-4 py-4 text-slate-500">
                  Loading...
                </td>
              </tr>
            ) : data.courses.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-4 py-4 text-slate-500">
                  No courses yet.
                </td>
              </tr>
            ) : (
              data.courses.map((c) => (
                <tr key={c.id} className="border-t border-stone-100">
                  <td className="px-4 py-2.5 font-medium text-slate-900">{c.name}</td>
                  <td className="px-4 py-2.5 text-right">{c.batches}</td>
                  <td className="px-4 py-2.5 text-right">{c.students}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Dash;
