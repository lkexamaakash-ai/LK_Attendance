"use client";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import { api, errorText, formatDate } from "../students/shared";
import TrendChart from "./TrendChart";

// Weekly test results of one student, for the admin's view of the profile.
// A branch admin gets only the tests of their own branch (the server decides that).
const StudentTestResults = ({ studentId }) => {
  const [data, setData] = useState(null);

  useEffect(() => {
    api("get", `weeklyTests/student/${studentId}`)
      .then(({ data: res }) => setData(res.data))
      .catch((err) => toast.error(errorText(err, "Could not load the test results")));
  }, [studentId]);

  const s = data?.summary;

  return (
    <div className="rounded-2xl border border-stone-200 p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold text-slate-900">Weekly tests</h3>
        {s && s.total > 0 && (
          <p className="text-xs text-slate-500">
            {s.total} tests · {s.present} present · {s.absent} absent
            {s.averagePercentage !== null ? ` · average ${s.averagePercentage}%` : ""}
          </p>
        )}
      </div>
      {!data ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : data.tests.length === 0 ? (
        <EmptyState message="No test results yet" />
      ) : (
        <>
        {data.tests.filter((t) => t.percentage !== null).length > 1 && (
          <div className="mb-4">
            <TrendChart
              labels={[...data.tests].reverse().map((t) => t.name)}
              series={[{ name: "Marks (%)", color: "#7a1f3d", points: [...data.tests].reverse().map((t) => t.percentage) }]}
              height={150}
            />
          </div>
        )}
        <div className="max-h-72 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-xs text-slate-500">
              <tr>
                {["Date", "Test", "Course", "Result"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.tests.map((t) => (
                <tr key={t.testId} className="border-t border-stone-100">
                  <td className="whitespace-nowrap px-3 py-2">{formatDate(t.testDate)}</td>
                  <td className="px-3 py-2 font-medium text-slate-800">{t.name}</td>
                  <td className="px-3 py-2 text-slate-600">{t.course}</td>
                  <td className="px-3 py-2">
                    {t.status === "ABSENT" ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Absent</span>
                    ) : t.marks === null ? (
                      <span className="text-xs text-slate-400">Marks pending</span>
                    ) : (
                      <>
                        {t.marks}/{t.maxMarks}
                        <span className="ml-1 text-xs text-slate-500">({t.percentage}%)</span>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </div>
  );
};

export default StudentTestResults;
