"use client";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import { api, errorText, formatDate } from "./shared";

// One card per batch: percentage, present / absent and the list of dates.
export const AttendanceBatchCards = ({ batches }) =>
  batches.length === 0 ? (
    <EmptyState message="No attendance recorded yet" />
  ) : (
    <div className="space-y-4">
      {batches.map((b) => (
        <div key={b.batchId} className="rounded-lg border border-stone-200">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50 px-4 py-3">
            <div>
              <p className="font-semibold text-maroon-800">{b.batchName}</p>
              <p className="text-xs text-slate-500">
                {b.course} · {b.branch}
              </p>
            </div>
            <div className="text-right">
              <p className="text-2xl font-semibold text-maroon-800">{b.percentage}%</p>
              <p className="text-xs text-slate-500">
                {b.present} present · {b.absent} absent
              </p>
            </div>
          </div>
          <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto">
            {b.records.map((r, i) => (
              <li key={i} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
                <span className="text-slate-700">
                  {formatDate(r.date)} · {r.subject}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    r.status === "PRESENT" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                  }`}
                >
                  {r.status === "PRESENT" ? "Present" : "Absent"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );

// Shown on a student's profile for admins. A branch admin gets only the batches of their own branch
// (the server decides that), a super admin gets everything.
export const AdminStudentAttendance = ({ studentId }) => {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api("get", `studentAttendance/student/${studentId}`)
      .then(({ data }) => setBatches(data.data || []))
      .catch((err) => toast.error(errorText(err, "Could not load the attendance")))
      .finally(() => setLoading(false));
  }, [studentId]);

  return (
    <div className="rounded-2xl border border-stone-200 p-5">
      <h3 className="mb-4 text-base font-semibold text-slate-900">Attendance</h3>
      {loading ? <p className="text-sm text-slate-500">Loading attendance...</p> : <AttendanceBatchCards batches={batches} />}
    </div>
  );
};
