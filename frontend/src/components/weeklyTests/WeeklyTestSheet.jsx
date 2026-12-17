"use client";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import EmptyState from "../layout/EmptyState";
import WhatsAppButton from "../layout/WhatsAppButton";
import { api, errorText, formatDate } from "../students/shared";

const pctOf = (marks, max) => Math.round((marks / max) * 1000) / 10;

// The text of the WhatsApp message for the student or for the parent.
const buildMessage = ({ to, s, test, stats }) => {
  const when = formatDate(test.testDate);
  const what = `${test.name} (${test.course.name})`;
  if (s.status === "ABSENT") {
    return to === "parent"
      ? `Dear Parent, ${s.name} was absent in ${what} held on ${when}. Please make sure ${s.name} attends the next test.`
      : `Hello ${s.name}, you were absent in ${what} held on ${when}. Please contact your branch about this test.`;
  }
  const score = `${s.marks}/${test.maxMarks} (${pctOf(s.marks, test.maxMarks)}%)`;
  const classInfo = [
    stats.average !== null ? `Class average: ${stats.average}` : "",
    stats.highest !== null ? `highest: ${stats.highest}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  if (to === "parent") {
    return `Dear Parent, ${s.name} scored ${score} in ${what} held on ${when}.${classInfo ? ` ${classInfo}.` : ""}`;
  }
  return `Hello ${s.name}, your result in ${what} held on ${when}: ${score}.${s.rank ? ` Your rank: ${s.rank}.` : ""}${
    classInfo ? ` ${classInfo}.` : ""
  } Keep working hard!`;
};

const Stat = ({ label, value }) => (
  <div className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2">
    <p className="text-xs text-slate-500">{label}</p>
    <p className="text-lg font-semibold text-maroon-800">{value}</p>
  </div>
);

// Marks sheet of one weekly test: Present / Absent, marks and the WhatsApp messages.
const WeeklyTestSheet = ({ testId, backPath }) => {
  const router = useRouter();
  const [sheet, setSheet] = useState(null);
  const [rows, setRows] = useState({}); // studentId -> { status, marks, remark } (what is on the screen)
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const apply = useCallback((data) => {
    setSheet(data);
    const next = {};
    for (const s of data.students) {
      next[s.id] = { status: s.status, marks: s.marks === null ? "" : String(s.marks), remark: s.remark || "" };
    }
    setRows(next);
  }, []);

  useEffect(() => {
    api("get", `weeklyTests/${testId}/sheet`)
      .then(({ data }) => apply(data.data))
      .catch((err) => toast.error(errorText(err, "Could not load the test")))
      .finally(() => setLoading(false));
  }, [testId, apply]);

  const isDirty = useCallback(
    (s) => {
      const r = rows[s.id];
      if (!r || !r.status) return false;
      const marks = r.status === "PRESENT" && r.marks !== "" ? Number(r.marks) : null;
      return !s.saved || r.status !== s.status || marks !== s.marks || (r.remark || "") !== (s.remark || "");
    },
    [rows],
  );

  const dirtyCount = useMemo(() => (sheet ? sheet.students.filter(isDirty).length : 0), [sheet, isDirty]);

  if (loading) return <p className="m-6 text-sm text-slate-500">Loading...</p>;
  if (!sheet) return <p className="m-6 text-sm text-slate-500">Test not found.</p>;

  const { test, stats, students } = sheet;
  const unmarked = students.filter((s) => !rows[s.id]?.status).length;

  const setRow = (id, patch) => setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const markAllPresent = () =>
    setRows((prev) => {
      const next = { ...prev };
      for (const s of students) if (!next[s.id]?.status) next[s.id] = { ...next[s.id], status: "PRESENT", marks: "" };
      return next;
    });

  const save = async () => {
    const records = [];
    for (const s of students) {
      const r = rows[s.id];
      if (!r?.status) continue;
      if (r.status === "PRESENT" && r.marks !== "") {
        const m = Number(r.marks);
        if (!Number.isFinite(m) || m < 0) return toast.error(`${s.name}: marks must be a number`);
        if (m > test.maxMarks) return toast.error(`${s.name}: marks cannot be more than ${test.maxMarks}`);
      }
      records.push({
        studentId: s.id,
        status: r.status,
        marks: r.status === "PRESENT" && r.marks !== "" ? Number(r.marks) : null,
        remark: r.remark,
      });
    }
    if (!records.length) return toast.error("Mark at least one student Present or Absent");
    try {
      setSaving(true);
      const { data } = await api("post", `weeklyTests/${test.id}/results`, { records });
      apply(data.data);
      toast.success("Saved");
    } catch (err) {
      toast.error(errorText(err, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  // remember that the message was opened in WhatsApp
  const messageOpened = async (studentId, to) => {
    try {
      const { data } = await api("post", `weeklyTests/${test.id}/message`, { studentId, to });
      setSheet((prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === studentId ? { ...s, studentMsgSentAt: data.data.studentMsgSentAt, parentMsgSentAt: data.data.parentMsgSentAt } : s,
        ),
      }));
    } catch (err) {
      toast.error(errorText(err, "Could not note the message as sent"));
    }
  };

  const exportExcel = () => {
    const out = students.map((s, i) => ({
      "#": i + 1,
      Name: s.name,
      Phone: s.phoneNumber,
      "Parent phone": s.parentPhoneNumber || "",
      Status: s.status === "PRESENT" ? "Present" : s.status === "ABSENT" ? "Absent" : "Not marked",
      Marks: s.marks === null ? "" : s.marks,
      "Maximum marks": test.maxMarks,
      Percentage: s.marks === null ? "" : pctOf(s.marks, test.maxMarks),
      Rank: s.rank || "",
      Remark: s.remark || "",
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(out), "Results");
    XLSX.writeFile(wb, `${test.name}-${test.course.name}.xlsx`.replace(/[\\/:*?"<>|]/g, "-"));
  };

  const sentMark = (at) => (at ? " ✓" : "");

  return (
    <div className="m-2 flex h-[91%] flex-col rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <button
        onClick={() => router.push(backPath)}
        className="mb-3 flex w-fit cursor-pointer items-center gap-1.5 text-sm font-medium text-maroon-700 hover:text-maroon-800"
      >
        <ArrowLeft className="size-4" /> Back to tests
      </button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">{test.name}</h2>
          <p className="text-sm text-slate-500">
            {test.course.name} · {test.batch ? test.batch.name : "All batches"} · {test.branch.name} · {formatDate(test.testDate)} ·
            Maximum marks {test.maxMarks}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="cursor-pointer" onClick={exportExcel}>
            <Download className="size-4" /> Excel
          </Button>
          <Button variant="outline" className="cursor-pointer" onClick={markAllPresent} disabled={unmarked === 0}>
            Mark all Present
          </Button>
          <Button className="cursor-pointer" onClick={save} disabled={saving || dirtyCount === 0}>
            {saving ? "Saving..." : dirtyCount ? `Save (${dirtyCount})` : "Saved"}
          </Button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Stat label="Present" value={stats.present} />
        <Stat label="Absent" value={stats.absent} />
        <Stat label="Average" value={stats.average ?? "-"} />
        <Stat label="Highest" value={stats.highest ?? "-"} />
        <Stat label="Lowest" value={stats.lowest ?? "-"} />
      </div>

      <div className="mt-4 min-h-0 flex-1 overflow-auto">
        {students.length === 0 ? (
          <EmptyState message="No students are enrolled in this course." />
        ) : (
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-maroon-50 text-maroon-800">
              <tr>
                {["Student", "Status", "Marks", "Rank", "Remark", "WhatsApp"].map((h) => (
                  <th key={h} className="px-3 py-2 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {students.map((s) => {
                const r = rows[s.id] || {};
                const dirty = isDirty(s);
                const canMessage = s.saved && !dirty && (s.status === "ABSENT" || s.marks !== null);
                return (
                  <tr key={s.id} className={`border-t border-stone-100 ${dirty ? "bg-amber-50/60" : ""}`}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-slate-900">{s.name}</p>
                      <p className="text-xs text-slate-500">
                        {s.phoneNumber}
                        {s.parentPhoneNumber ? ` · Parent ${s.parentPhoneNumber}` : " · No parent number"}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <div className="inline-flex overflow-hidden rounded-lg border border-stone-300 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => setRow(s.id, { status: "PRESENT" })}
                          className={`cursor-pointer px-3 py-1.5 ${r.status === "PRESENT" ? "bg-green-600 text-white" : "bg-white text-slate-600 hover:bg-stone-50"}`}
                        >
                          Present
                        </button>
                        <button
                          type="button"
                          onClick={() => setRow(s.id, { status: "ABSENT", marks: "" })}
                          className={`cursor-pointer border-l border-stone-300 px-3 py-1.5 ${r.status === "ABSENT" ? "bg-red-600 text-white" : "bg-white text-slate-600 hover:bg-stone-50"}`}
                        >
                          Absent
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          value={r.marks ?? ""}
                          onChange={(e) => setRow(s.id, { marks: e.target.value })}
                          disabled={r.status !== "PRESENT"}
                          inputMode="decimal"
                          placeholder="-"
                          className="h-9 w-20 rounded-md border border-stone-300 px-2 text-sm outline-none focus:border-gold-500 disabled:bg-stone-100"
                        />
                        <span className="text-xs text-slate-400">/ {test.maxMarks}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-slate-700">{s.rank ?? "-"}</td>
                    <td className="px-3 py-2">
                      <input
                        value={r.remark ?? ""}
                        onChange={(e) => setRow(s.id, { remark: e.target.value })}
                        maxLength={200}
                        placeholder="Optional"
                        className="h-9 w-full min-w-[140px] rounded-md border border-stone-300 px-2 text-sm outline-none focus:border-gold-500"
                      />
                    </td>
                    <td className="px-3 py-2">
                      {canMessage ? (
                        <div className="flex flex-wrap gap-1.5">
                          <WhatsAppButton
                            compact
                            label={`Student${sentMark(s.studentMsgSentAt)}`}
                            phone={s.phoneNumber}
                            name={s.name}
                            message={buildMessage({ to: "student", s, test, stats })}
                            onOpen={() => messageOpened(s.id, "student")}
                          />
                          {s.parentPhoneNumber ? (
                            <WhatsAppButton
                              compact
                              label={`Parent${sentMark(s.parentMsgSentAt)}`}
                              phone={s.parentPhoneNumber}
                              name={`Parent of ${s.name}`}
                              message={buildMessage({ to: "parent", s, test, stats })}
                              onOpen={() => messageOpened(s.id, "parent")}
                            />
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {dirty || !s.saved ? "Save first" : "Enter marks"}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default WeeklyTestSheet;
