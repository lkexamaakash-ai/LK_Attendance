"use client";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import { api, errorText, formatDate } from "../students/shared";
import TrendChart from "./TrendChart";

// A student's own weekly test results: marks, percentage, class average and rank.
const StudentTests = () => {
  const [data, setData] = useState(null);

  useEffect(() => {
    api("get", "weeklyTests/mine")
      .then(({ data: res }) => setData(res.data))
      .catch((err) => toast.error(errorText(err, "Could not load your test results")));
  }, []);

  if (!data) return <p className="m-6 text-sm text-slate-500">Loading...</p>;
  const { tests, summary } = data;
  const labels = tests.map((t) => t.name);

  return (
    <div className="m-2 h-[91%] space-y-4 overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
      {tests.length === 0 ? (
        <EmptyState message="No test results yet" />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {[
              ["Tests", summary.total],
              ["Given", summary.present],
              ["Absent", summary.absent],
              ["My average", summary.averagePercentage === null ? "-" : `${summary.averagePercentage}%`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="text-lg font-semibold text-maroon-800">{value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-stone-200 p-4">
            <h3 className="mb-2 text-sm font-semibold text-slate-800">My marks, week by week</h3>
            <TrendChart
              labels={labels}
              series={[
                { name: "Class average", color: "#a8a29e", dashed: true, points: tests.map((t) => t.classAveragePct) },
                { name: "Me", color: "#7a1f3d", points: tests.map((t) => t.percentage) },
              ]}
            />
          </div>

          <div className="overflow-x-auto rounded-xl border border-stone-200">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-maroon-50 text-maroon-800">
                <tr>
                  {["Date", "Test", "Marks", "Class average", "Rank"].map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...tests].reverse().map((t) => (
                  <tr key={t.testId} className="border-t border-stone-100">
                    <td className="whitespace-nowrap px-3 py-2">{formatDate(t.testDate)}</td>
                    <td className="px-3 py-2 font-medium text-slate-900">
                      {t.name}
                      <span className="block text-xs text-slate-500">{t.course}</span>
                    </td>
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
                    <td className="px-3 py-2">{t.classAveragePct === null ? "-" : `${t.classAveragePct}%`}</td>
                    <td className="px-3 py-2">{t.rank ? `${t.rank} of ${t.outOf}` : "-"}</td>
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

export default StudentTests;
