"use client";
import EmptyState from "@/components/layout/EmptyState";
import { Button } from "@/components/ui/button";
import { Plus, Search } from "lucide-react";
import React, { useState } from "react";
import { inputClass } from "../students/shared";

const branchOf = (s) => s.batch?.course?.branch?.name || "-";
const courseOf = (s) => s.batch?.course?.name || "-";
const facultyOf = (s) => (s.facultySubjects || []).map((f) => f.faculty.name).join(", ");
const unique = (items) => [...new Set(items)].sort((a, b) => a.localeCompare(b));

// Subject list with search and filters. actions(subject) draws the row's menu.
const SubjectTable = ({ subjects, onAdd, actions }) => {
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("");
  const [course, setCourse] = useState("");

  const branches = unique(subjects.map(branchOf));
  const inBranch = subjects.filter((s) => !branch || branchOf(s) === branch);
  const q = search.trim().toLowerCase();
  const list = inBranch.filter(
    (s) => (!course || courseOf(s) === course) && (!q || `${s.name} ${facultyOf(s)}`.toLowerCase().includes(q))
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-64 max-w-full">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <input className={`${inputClass} !pl-9`} placeholder="Search subject or faculty" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {branches.length > 1 && (
          <select
            aria-label="Branch"
            className={`${inputClass} !w-44`}
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value);
              setCourse("");
            }}
          >
            <option value="">All branches</option>
            {branches.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        )}
        <select aria-label="Course" className={`${inputClass} !w-64 max-w-full`} value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">All courses</option>
          {unique(inBranch.map(courseOf)).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <span className="text-sm text-slate-500">
          {list.length} subject{list.length === 1 ? "" : "s"}
        </span>
        <Button className="ml-auto cursor-pointer" onClick={onAdd}>
          <Plus className="size-4" /> Add New Subject
        </Button>
      </div>

      {list.length === 0 ? (
        <EmptyState message="No Subjects" />
      ) : (
        <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-stone-200">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-maroon-50 text-maroon-800">
              <tr>
                {["#", "Subject", "Course & batch", "Branch", "Assigned faculty", "Cycle", "Lectures (done / total)", "Actions"].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((s, i) => {
                const done = (s.lectureSchedules || []).reduce((n, l) => n + (l.attendance?.length || 0), 0);
                const total = (s.lectureSchedules || []).reduce((n, l) => n + (l.TotalScheduled || 0), 0);
                const faculty = facultyOf(s);
                return (
                  <tr key={s.id} className="border-t border-stone-100 hover:bg-maroon-50/50">
                    <td className="px-4 py-3 text-slate-400">{i + 1}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{s.name}</td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800">{courseOf(s)}</p>
                      <span className="mt-1 inline-block rounded-full bg-stone-100 px-2 py-0.5 text-xs text-slate-600">{s.batch?.name}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{branchOf(s)}</td>
                    <td className="px-4 py-3">
                      {faculty ? (
                        <div className="flex items-center gap-2">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-maroon-50 text-xs font-semibold text-maroon-800">
                            {faculty.charAt(0).toUpperCase()}
                          </span>
                          <span className="text-slate-800">{faculty}</span>
                        </div>
                      ) : (
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Not assigned</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{s.cycleCount}</td>
                    <td className="px-4 py-3">
                      <p className="text-slate-800">
                        <span className="font-semibold">{done}</span> / {total || "-"}
                      </p>
                      <div className="mt-1 h-1.5 w-32 rounded-full bg-stone-200">
                        <div className="h-full rounded-full bg-maroon-700" style={{ width: `${total ? Math.min(100, (done / total) * 100) : 0}%` }} />
                      </div>
                    </td>
                    <td className="px-4 py-3">{actions(s)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
};

export default SubjectTable;
