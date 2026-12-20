"use client";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import WhatsAppButton from "../layout/WhatsAppButton";
import { api, errorText, formatDate } from "../students/shared";
import TrendChart from "./TrendChart";

const selectClass = "h-10 rounded-md border border-stone-300 bg-white px-3 text-sm outline-none focus:border-gold-500";

const Stat = ({ label, value }) => (
  <div className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2">
    <p className="text-xs text-slate-500">{label}</p>
    <p className="text-lg font-semibold text-maroon-800">{value}</p>
  </div>
);

// Report of the weekly tests of a course (or one batch): ranking, week-by-week trend and low performers.
const WeeklyTestReport = ({ role, backPath }) => {
  const router = useRouter();
  const isSuper = role === "SUPER_ADMIN";
  const [filters, setFilters] = useState({ branches: [], courses: [] });
  const [branchId, setBranchId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [threshold, setThreshold] = useState("40");
  const [result, setResult] = useState(null); // { key, data } of the last answer
  const [open, setOpen] = useState(null); // student whose trend is shown

  useEffect(() => {
    api("get", "weeklyTests/filters")
      .then(({ data: res }) => setFilters(res.data))
      .catch((err) => toast.error(errorText(err, "Could not load the courses")));
  }, []);

  const key = `${courseId}|${batchId}|${from}|${to}|${threshold}`;

  useEffect(() => {
    if (!courseId) return;
    api("get", "weeklyTests/report", null, {
      courseId,
      batchId: batchId || undefined,
      from: from || undefined,
      to: to || undefined,
      threshold: threshold || undefined,
    })
      .then(({ data: res }) => setResult({ key, data: res.data }))
      .catch((err) => {
        setResult({ key, data: null });
        toast.error(errorText(err, "Could not load the report"));
      });
  }, [courseId, batchId, from, to, threshold, key]);

  // the answer counts only while it matches what is chosen now
  const data = result && result.key === key ? result.data : null;
  const loading = !!courseId && !(result && result.key === key);

  const visibleCourses = filters.courses.filter((c) => !branchId || String(c.branchId) === branchId);
  const course = filters.courses.find((c) => String(c.id) === courseId);

  const labels = data ? data.tests.map((t) => t.name) : [];
  const classSeries = data ? { name: "Class average", color: "#a8a29e", dashed: true, points: data.tests.map((t) => t.averagePct) } : null;
  const overallAvg = useMemo(() => {
    if (!data) return null;
    const vals = data.tests.filter((t) => t.averagePct !== null).map((t) => t.averagePct);
    return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
  }, [data]);
  const low = data ? data.students.filter((s) => s.lowPerformance).sort((a, b) => a.avgPct - b.avgPct) : [];

  const lowMessage = (s, to) =>
    to === "parent"
      ? `Dear Parent, ${s.name}'s average in the weekly tests of ${data.course.name} is ${s.avgPct}%, which is below the expected level. Please help ${s.name} to practise regularly. Feel free to contact us.`
      : `Hello ${s.name}, your average in the weekly tests of ${data.course.name} is ${s.avgPct}%. Please focus on regular practice. Contact us if you need any help.`;

  return (
    <div className="m-2 flex h-[91%] flex-col rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <button
        onClick={() => router.push(backPath)}
        className="mb-3 flex w-fit cursor-pointer items-center gap-1.5 text-sm font-medium text-maroon-700 hover:text-maroon-800"
      >
        <ArrowLeft className="size-4" /> Back to tests
      </button>

      <div className="flex flex-wrap items-end gap-3">
        {isSuper && (
          <select
            className={selectClass}
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setCourseId("");
              setBatchId("");
            }}
          >
            <option value="">All branches</option>
            {filters.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <select
          className={selectClass}
          value={courseId}
          onChange={(e) => {
            setCourseId(e.target.value);
            setBatchId("");
          }}
        >
          <option value="">Select course</option>
          {visibleCourses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {isSuper && !branchId ? ` · ${c.branchName}` : ""}
            </option>
          ))}
        </select>
        {course && (
          <select className={selectClass} value={batchId} onChange={(e) => setBatchId(e.target.value)}>
            <option value="">All batches</option>
            {course.batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <label className="text-xs text-slate-500">
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`${selectClass} ml-1`} />
        </label>
        <label className="text-xs text-slate-500">
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`${selectClass} ml-1`} />
        </label>
        <label className="text-xs text-slate-500">
          Low if below
          <input
            value={threshold}
            onChange={(e) => setThreshold(e.target.value.replace(/[^\d.]/g, ""))}
            className={`${selectClass} ml-1 w-16`}
            inputMode="decimal"
          />
          %
        </label>
      </div>

      <div className="mt-4 min-h-0 flex-1 space-y-6 overflow-y-auto">
        {!courseId ? (
          <EmptyState message="Choose a course (and a batch) to see its report." />
        ) : loading ? (
          <p className="p-4 text-sm text-slate-500">Loading...</p>
        ) : !data || data.tests.length === 0 ? (
          <EmptyState message="No tests in this selection yet." />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Stat label="Tests" value={data.tests.length} />
              <Stat label="Students" value={data.students.length} />
              <Stat label="Overall average" value={overallAvg === null ? "-" : `${overallAvg}%`} />
              <Stat label="Low performance" value={low.length} />
            </div>

            <div className="rounded-xl border border-stone-200 p-4">
              <h3 className="mb-2 text-sm font-semibold text-slate-800">Class average, week by week</h3>
              <TrendChart labels={labels} series={[{ name: "Class average", color: "#7a1f3d", points: data.tests.map((t) => t.averagePct) }]} />
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">Ranking</h3>
              <div className="overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-maroon-50 text-maroon-800">
                    <tr>
                      {["Rank", "Student", "Average", "Tests given", "Absent", ""].map((h) => (
                        <th key={h} className="px-3 py-2 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.students.map((s) => (
                      <React.Fragment key={s.id}>
                        <tr className="border-t border-stone-100">
                          <td className="px-3 py-2 font-semibold text-maroon-800">{s.rank ?? "-"}</td>
                          <td className="px-3 py-2 font-medium text-slate-900">{s.name}</td>
                          <td className="px-3 py-2">
                            {s.avgPct === null ? "-" : `${s.avgPct}%`}
                            {s.lowPerformance && (
                              <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Low</span>
                            )}
                          </td>
                          <td className="px-3 py-2">{s.attended}</td>
                          <td className="px-3 py-2">{s.absent}</td>
                          <td className="px-3 py-2 text-right">
                            <button
                              onClick={() => setOpen(open === s.id ? null : s.id)}
                              className="cursor-pointer text-xs font-medium text-maroon-700 hover:underline"
                            >
                              {open === s.id ? "Hide graph" : "Graph"}
                            </button>
                          </td>
                        </tr>
                        {open === s.id && (
                          <tr className="bg-stone-50/60">
                            <td colSpan={6} className="px-4 py-3">
                              <TrendChart
                                labels={labels}
                                series={[classSeries, { name: s.name, color: "#7a1f3d", points: s.scores.map((x) => x.pct) }]}
                              />
                              <p className="mt-1 text-xs text-slate-500">
                                A gap in the line means the student was absent or has no marks for that week.
                              </p>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">
                Low performance <span className="font-normal text-slate-500">(average below {data.threshold}%)</span>
              </h3>
              {low.length === 0 ? (
                <p className="text-sm text-slate-500">No student is below {data.threshold}%.</p>
              ) : (
                <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                  {low.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                      <span>
                        <b className="text-slate-900">{s.name}</b>
                        <span className="ml-2 text-slate-500">
                          {s.avgPct}% · {s.attended} given · {s.absent} absent
                        </span>
                      </span>
                      <span className="flex gap-1.5">
                        <WhatsAppButton compact label="Student" phone={s.phoneNumber} name={s.name} message={lowMessage(s, "student")} />
                        {s.parentPhoneNumber && (
                          <WhatsAppButton compact label="Parent" phone={s.parentPhoneNumber} name={`Parent of ${s.name}`} message={lowMessage(s, "parent")} />
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">Tests</h3>
              <div className="overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-stone-50 text-xs text-slate-500">
                    <tr>
                      {["Date", "Test", "Present", "Absent", "Average"].map((h) => (
                        <th key={h} className="px-3 py-2 font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.tests.map((t) => (
                      <tr key={t.id} className="border-t border-stone-100">
                        <td className="whitespace-nowrap px-3 py-2">{formatDate(t.testDate)}</td>
                        <td className="px-3 py-2 font-medium text-slate-800">{t.name}</td>
                        <td className="px-3 py-2">{t.present}</td>
                        <td className="px-3 py-2">{t.absent}</td>
                        <td className="px-3 py-2">{t.averagePct === null ? "-" : `${t.averagePct}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default WeeklyTestReport;
