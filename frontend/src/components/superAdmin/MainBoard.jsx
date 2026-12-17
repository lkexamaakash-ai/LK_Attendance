"use client";
import {
  Briefcase,
  Building2,
  CalendarX2,
  CircleCheck,
  CircleX,
  ClipboardList,
  GraduationCap,
  Users,
} from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import StatCard from "../layout/StatCard";
import { api, errorText, formatDate } from "../students/shared";

const Heading = ({ children, note }) => (
  <div className="mb-3 mt-6 flex flex-wrap items-baseline gap-2 first:mt-0">
    <h3 className="text-sm font-semibold text-slate-800">{children}</h3>
    {note && <span className="text-xs text-slate-500">{note}</span>}
  </div>
);

// Super admin dashboard: counts, today's lectures, this week's tests and a branch-wise table.
export const MainBoard = () => {
  const [data, setData] = useState(null);

  useEffect(() => {
    api("get", "users/dashboard/summary")
      .then(({ data: res }) => setData(res.data))
      .catch((err) => toast.error(errorText(err, "Could not load the dashboard")));
  }, []);

  const v = (n) => (data ? n : "-");

  return (
    <div className="m-2 h-[91%] overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="grid w-full grid-cols-1 content-start gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Branches" icon={Building2}>
          {v(data?.counts.branches)}
        </StatCard>
        <StatCard label="Faculty" icon={GraduationCap}>
          {v(data?.counts.faculty)}
        </StatCard>
        <StatCard label="Staff" icon={Briefcase} tone="gold">
          {v(data?.counts.staff)}
        </StatCard>
        <StatCard label="Students" icon={Users} tone="slate">
          {v(data?.counts.students)}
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

      <Heading note={data ? `${formatDate(data.week.from)} to ${formatDate(data.week.to)}` : ""}>Weekly tests this week</Heading>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tests" icon={ClipboardList}>
          {v(data?.week.tests)}
        </StatCard>
      </div>

      <Heading>Branch-wise</Heading>
      <div className="overflow-x-auto rounded-xl border border-stone-200">
        <table className="w-full min-w-[420px] text-left text-sm">
          <thead className="bg-maroon-50 text-maroon-800">
            <tr>
              {["Branch", "Students", "Faculty", "Staff"].map((h, i) => (
                <th key={h} className={`px-4 py-2.5 font-semibold ${i ? "text-right" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!data ? (
              <tr>
                <td colSpan={4} className="px-4 py-4 text-slate-500">
                  Loading...
                </td>
              </tr>
            ) : data.branches.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-4 text-slate-500">
                  No branches yet.
                </td>
              </tr>
            ) : (
              <>
                {data.branches.map((b) => (
                  <tr key={b.id} className="border-t border-stone-100">
                    <td className="px-4 py-2.5 font-medium text-slate-900">{b.name}</td>
                    <td className="px-4 py-2.5 text-right">{b.students}</td>
                    <td className="px-4 py-2.5 text-right">{b.faculty}</td>
                    <td className="px-4 py-2.5 text-right">{b.staff}</td>
                  </tr>
                ))}
              </>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        A student who studies in more than one branch, or a faculty who teaches in more than one branch, is counted in
        each of those branches. The cards above count every person once.
      </p>
    </div>
  );
};
