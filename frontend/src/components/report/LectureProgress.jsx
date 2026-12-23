"use client";
import React from "react";
import { Button } from "../ui/button";

// Only CONDUCTED attendance counts as a lecture done.
const doneOf = (lecture) => (lecture.attendance || []).filter((a) => a.status === "CONDUCTED").length;

const sum = (rows) =>
  rows.reduce((acc, r) => ({ total: acc.total + r.total, done: acc.done + r.done }), { total: 0, done: 0 });

const leftOf = ({ total, done }) => Math.max(total - done, 0);
const pctOf = ({ total, done }) => (total ? Math.min(Math.round((done * 100) / total), 100) : 0);

// Lectures grouped by course + subject, with one entry per batch.
export const groupLectures = (lectures = []) => {
  const groups = {};
  lectures.forEach((lec) => {
    const course = lec.batch?.course?.name;
    const subject = lec.subject?.name;
    const batch = lec.batch?.name;
    const key = `${lec.batch?.course?.id}-${subject}`;
    groups[key] ??= { key, course, subject, batches: {} };
    groups[key].batches[batch] ??= { name: batch, total: 0, done: 0 };
    groups[key].batches[batch].total += lec.TotalScheduled || 0;
    groups[key].batches[batch].done += doneOf(lec);
  });
  return Object.values(groups).map((g) => {
    const batches = Object.values(g.batches);
    return { ...g, batches, ...sum(batches) };
  });
};

const Bar = ({ value, className = "bg-maroon-800", track = "bg-stone-200" }) => (
  <span
    role="progressbar"
    aria-valuenow={value}
    aria-valuemin={0}
    aria-valuemax={100}
    className={`block h-2.5 overflow-hidden rounded-full ${track}`}
  >
    <span className={`block h-full rounded-full ${className}`} style={{ width: `${value}%` }} />
  </span>
);

export const SubjectCards = ({ groups }) =>
  groups.length === 0 ? (
    <p className="text-sm text-slate-500">No lectures assigned yet</p>
  ) : (
    <div className="space-y-4">
      {groups.map((g) => (
        <section key={g.key}>
          <h4 className="mb-2 font-semibold text-slate-800">
            {g.subject} <span className="font-normal text-slate-500">({g.course}), {g.done} of {g.total} done</span>
          </h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.batches.map((b) => (
              <div key={b.name} className="rounded-xl bg-maroon-50 p-3">
                <p className="text-sm text-slate-600">{b.name} batch</p>
                <p className="mb-2 text-2xl font-bold text-maroon-800">{leftOf(b)} left</p>
                <Bar value={pctOf(b)} />
                <p className="mt-2 text-sm text-slate-600">{b.done} of {b.total} done</p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );

// Faculty view of the Report page. `branchId` empty means all branches.
const FacultyLectureProgress = ({ faculty, branchId, onFullDetails }) => {
  const rows = faculty.map((f) => {
    const groups = groupLectures(
      (f.lectures || []).filter((l) => !branchId || l.batch?.course?.branchId === Number(branchId)),
    );
    return { user: f, groups, ...sum(groups) };
  });
  const all = sum(rows);
  const left = rows.reduce((n, r) => n + leftOf(r), 0);

  return (
    <div className="space-y-3 pt-3">
      <div className="space-y-3 rounded-2xl bg-maroon-800 p-5 text-white">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-2xl font-bold">{all.done} of {all.total} lectures done</p>
          <p>{left} remaining · {rows.length} faculty</p>
        </div>
        <Bar value={pctOf(all)} className="bg-amber-300" track="bg-black/30" />
      </div>

      {rows.map((r) => (
        <details key={r.user.id} className="rounded-xl border border-stone-200 bg-white">
          <summary className="flex cursor-pointer flex-wrap items-center gap-4 px-5 py-4">
            <span className="flex-[1_1_180px] text-lg font-semibold text-slate-900">{r.user.name}</span>
            <span className="flex-[2_1_220px]"><Bar value={pctOf(r)} /></span>
            <span className="w-12 text-right font-bold">{pctOf(r)}%</span>
            <span className="w-44 text-slate-600">{r.done} done, <b>{leftOf(r)} left</b></span>
          </summary>
          <div className="space-y-4 border-t border-stone-200 px-5 py-4">
            <SubjectCards groups={r.groups} />
            <Button size="sm" variant="outline" onClick={() => onFullDetails(r.user)}>
              Full details
            </Button>
          </div>
        </details>
      ))}
    </div>
  );
};

export default FacultyLectureProgress;
