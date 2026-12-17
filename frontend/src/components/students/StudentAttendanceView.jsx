"use client";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { AttendanceBatchCards } from "./AttendanceBatchCards";
import { api, errorText } from "./shared";

// A student's own attendance, grouped by batch.
const StudentAttendanceView = () => {
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api("get", "studentAttendance/me")
      .then(({ data }) => setBatches(data.data || []))
      .catch((err) => toast.error(errorText(err, "Could not load your attendance")))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="m-6 text-sm text-slate-500">Loading...</p>;

  return (
    <div className="m-2 h-[91%] space-y-4 overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
      <AttendanceBatchCards batches={batches} />
    </div>
  );
};

export default StudentAttendanceView;
