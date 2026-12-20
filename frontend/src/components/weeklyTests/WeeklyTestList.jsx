"use client";
import { Button } from "@/components/ui/button";
import { ChartLine, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import { ModalShell, api, errorText, formatDate } from "../students/shared";
import WeeklyTestFormModal from "./WeeklyTestFormModal";

const selectClass = "h-10 rounded-md border border-stone-300 bg-white px-3 text-sm outline-none focus:border-gold-500";

// Weekly tests of the courses/batches: super admin sees all branches, a branch admin only their own.
const WeeklyTestList = ({ role, basePath }) => {
  const router = useRouter();
  const isSuper = role === "SUPER_ADMIN";
  const [filters, setFilters] = useState({ branches: [], courses: [] });
  const [branchId, setBranchId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [tests, setTests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null); // { test? } while the create/edit modal is open
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("get", "weeklyTests/filters")
      .then(({ data }) => setFilters(data.data))
      .catch((err) => toast.error(errorText(err, "Could not load the courses")));
  }, []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api("get", "weeklyTests", null, {
        branchId: branchId || undefined,
        courseId: courseId || undefined,
        batchId: batchId || undefined,
      });
      setTests(data.data);
    } catch (err) {
      toast.error(errorText(err, "Could not load the tests"));
    } finally {
      setLoading(false);
    }
  }, [branchId, courseId, batchId]);

  useEffect(() => {
    load();
  }, [load]);

  const visibleCourses = filters.courses.filter((c) => !branchId || String(c.branchId) === branchId);
  const selectedCourse = filters.courses.find((c) => String(c.id) === courseId);

  const confirmRemove = async () => {
    try {
      setBusy(true);
      await api("delete", `weeklyTests/${removing.id}`);
      toast.success("Test deleted");
      setRemoving(null);
      load();
    } catch (err) {
      toast.error(errorText(err, "Could not delete the test"));
    } finally {
      setBusy(false);
    }
  };

  const fmt = (n) => (n === null || n === undefined ? "-" : n);

  return (
    <>
      <div className="m-2 flex h-[91%] flex-col rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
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
            <option value="">All courses</option>
            {visibleCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {isSuper && !branchId ? ` · ${c.branchName}` : ""}
              </option>
            ))}
          </select>
          {selectedCourse && (
            <select className={selectClass} value={batchId} onChange={(e) => setBatchId(e.target.value)}>
              <option value="">All batches</option>
              {selectedCourse.batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <Button variant="outline" className="ml-auto cursor-pointer" onClick={() => router.push(`${basePath}/report`)}>
            <ChartLine className="size-4" /> Report
          </Button>
          <Button className="cursor-pointer" onClick={() => setForm({})}>
            <Plus className="size-4" /> New test
          </Button>
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-auto">
          {loading ? (
            <p className="p-4 text-sm text-slate-500">Loading...</p>
          ) : tests.length === 0 ? (
            <EmptyState message="No weekly tests yet. Create the first one with New test." />
          ) : (
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="sticky top-0 bg-maroon-50 text-maroon-800">
                <tr>
                  {["Date", "Test", "Course / Batch", "Present", "Absent", "Average", "Highest", ""].map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tests.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => router.push(`${basePath}/${t.id}`)}
                    className="cursor-pointer border-t border-stone-100 hover:bg-stone-50"
                  >
                    <td className="whitespace-nowrap px-3 py-2.5">{formatDate(t.testDate)}</td>
                    <td className="px-3 py-2.5 font-medium text-slate-900">{t.name}</td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {t.course.name}
                      <span className="block text-xs text-slate-500">
                        {t.batch ? t.batch.name : "All batches"}
                        {isSuper ? ` · ${t.branch.name}` : ""}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      {t.present}
                      <span className="text-xs text-slate-400"> / {t.studentCount}</span>
                    </td>
                    <td className="px-3 py-2.5">{t.absent}</td>
                    <td className="px-3 py-2.5">
                      {fmt(t.average)}
                      <span className="text-xs text-slate-400"> / {t.maxMarks}</span>
                    </td>
                    <td className="px-3 py-2.5">{fmt(t.highest)}</td>
                    <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <button
                          title="Edit"
                          onClick={() => setForm({ test: t })}
                          className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-maroon-50 hover:text-maroon-700"
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          title="Delete"
                          onClick={() => setRemoving(t)}
                          className="cursor-pointer rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {form && (
        <WeeklyTestFormModal
          courses={filters.courses}
          test={form.test}
          defaultCourseId={courseId}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            load();
          }}
        />
      )}

      {removing && (
        <ModalShell title="Delete this test?" onClose={() => setRemoving(null)}>
          <div className="px-6 py-5 text-sm text-slate-700">
            <b>{removing.name}</b> ({removing.course.name}, {formatDate(removing.testDate)}) and the marks of all its
            students will be deleted. This cannot be undone.
          </div>
          <div className="flex gap-3 border-t border-stone-100 px-6 py-4">
            <Button variant="outline" className="flex-1 cursor-pointer" onClick={() => setRemoving(null)} disabled={busy}>
              Cancel
            </Button>
            <Button className="flex-1 cursor-pointer bg-red-600 hover:bg-red-700" onClick={confirmRemove} disabled={busy}>
              {busy ? "Deleting..." : "Delete"}
            </Button>
          </div>
        </ModalShell>
      )}
    </>
  );
};

export default WeeklyTestList;
