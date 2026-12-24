"use client";
import { BellRing } from "lucide-react";
import React, { useEffect, useState } from "react";
import { api, formatDate } from "../students/shared";

// Today's date in India (YYYY-MM-DD), whatever the device's time zone is.
const todayIST = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }) : "";

const ROLE = { FACULTY: "Faculty", BRANCH_ADMIN: "Branch Admin", SUPER_ADMIN: "Super Admin" };

// Notice for the branch admin: student attendance marked today in their branch (refreshes every minute).
const TodayAttendanceNotice = () => {
  const [report, setReport] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const load = () => {
      const today = todayIST();
      api("get", "studentAttendance/report", undefined, { from: today, to: today })
        .then(({ data: res }) => {
          setReport(res.data);
          setFailed(false);
        })
        .catch(() => setFailed(true));
    };
    load();
    const timer = setInterval(load, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  // never keep showing yesterday's notice after midnight
  const rows = report && report.from === todayIST() ? report.rows : [];

  return (
    <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <BellRing className="h-4 w-4 text-amber-700" />
        <h3 className="text-sm font-semibold text-slate-800">Today&apos;s student attendance</h3>
        <span className="text-xs text-slate-500">{formatDate(todayIST())}</span>
      </div>

      {failed && <p className="mt-2 text-sm text-red-700">Could not update attendance. Retrying in a minute.</p>}

      {rows.length === 0 ? (
        !failed && <p className="mt-2 text-sm text-slate-600">{report ? "No attendance marked yet today." : "Loading..."}</p>
      ) : (
        <ul className="mt-2 max-h-60 divide-y divide-amber-100 overflow-y-auto">
          {rows.map((r) => (
            <li key={r.lectureId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <div>
                <p className="font-medium text-slate-900">
                  {r.faculty} · {r.batch} ({r.course})
                </p>
                <p className="text-xs text-slate-500">
                  {r.subject}, {formatTime(r.startTime)}
                  {r.markedBy && ` · Marked by ${r.markedBy.name} (${ROLE[r.markedBy.role] || r.markedBy.role})`}
                </p>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                Present: {r.present}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default TodayAttendanceNotice;
