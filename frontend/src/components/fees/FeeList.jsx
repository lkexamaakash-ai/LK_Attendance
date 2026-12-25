"use client";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import SearchBox from "../layout/SearchBox";
import WhatsAppButton from "../layout/WhatsAppButton";
import { api, errorText, formatDate } from "../students/shared";
import FeeDetailModal from "./FeeDetailModal";
import { STATUS, reminderMessage, rupees } from "./feeUtils";

const selectClass = "h-10 rounded-md border border-stone-300 bg-white px-3 text-sm outline-none focus:border-gold-500";
const PAGE_SIZE = 50;

const Stat = ({ label, value, tone = "" }) => (
  <div className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2">
    <p className="text-xs text-slate-500">{label}</p>
    <p className={`text-lg font-semibold ${tone || "text-maroon-800"}`}>{value}</p>
  </div>
);

// Fees of the students: who has paid, who owes how much and by when, and WhatsApp reminders.
const FeeList = ({ role }) => {
  const isSuper = role === "SUPER_ADMIN";
  const [filters, setFilters] = useState({ branches: [], courses: [] });
  const [branchId, setBranchId] = useState("");
  const [courseId, setCourseId] = useState("");
  const [status, setStatus] = useState(""); // all students, so a new one shows at once
  const [q, setQ] = useState("");
  const [query, setQuery] = useState(""); // q, after a short wait
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null); // enrollmentId

  useEffect(() => {
    api("get", "weeklyTests/filters")
      .then(({ data: res }) => setFilters(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(q);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const { data: res } = await api("get", "fees", null, {
        branchId: branchId || undefined,
        courseId: courseId || undefined,
        status: status || undefined,
        q: query || undefined,
        page,
        pageSize: PAGE_SIZE,
      });
      setData(res.data);
    } catch (err) {
      toast.error(errorText(err, "Could not load the fees"));
    } finally {
      setLoading(false);
    }
  }, [branchId, courseId, status, query, page]);

  useEffect(() => {
    load();
  }, [load]);

  const visibleCourses = filters.courses.filter((c) => !branchId || String(c.branchId) === branchId);
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  const reminderOpened = async (row) => {
    try {
      const { data: res } = await api("post", `fees/enrollment/${row.enrollmentId}/reminder`);
      setData((prev) => ({
        ...prev,
        rows: prev.rows.map((r) => (r.enrollmentId === row.enrollmentId ? { ...r, lastReminderAt: res.data.lastReminderAt } : r)),
      }));
    } catch (err) {
      toast.error(errorText(err, "Could not note the reminder"));
    }
  };

  const resetPage = (fn) => (e) => {
    fn(e.target.value);
    setPage(1);
  };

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
                setPage(1);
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
          <select className={selectClass} value={courseId} onChange={resetPage(setCourseId)}>
            <option value="">All courses</option>
            {visibleCourses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {isSuper && !branchId ? ` · ${c.branchName}` : ""}
              </option>
            ))}
          </select>
          <select className={selectClass} value={status} onChange={resetPage(setStatus)}>
            <option value="due">Pending + overdue</option>
            <option value="overdue">Overdue only</option>
            <option value="paid">Fully paid</option>
            <option value="not_set">Fee not set</option>
            <option value="">All</option>
          </select>
          <SearchBox value={q} onChange={setQ} className="ml-auto" />
        </div>

        {data && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Stat label="Students" value={data.summary.students} />
            <Stat label="Total fee" value={rupees(data.summary.totalFee)} />
            <Stat label="Collected" value={rupees(data.summary.paid)} tone="text-green-700" />
            <Stat label="Pending" value={rupees(data.summary.pending)} tone="text-amber-700" />
            <Stat label="Overdue" value={rupees(data.summary.overdue)} tone="text-red-700" />
            {data.summary.notSet > 0 && <Stat label="Fee not set" value={data.summary.notSet} tone="text-slate-600" />}
          </div>
        )}

        <div className="mt-4 min-h-0 flex-1 overflow-auto">
          {loading && !data ? (
            <p className="p-4 text-sm text-slate-500">Loading...</p>
          ) : !data || data.rows.length === 0 ? (
            <EmptyState message={query ? "No student matches your search" : "No students in this list"} />
          ) : (
            <table className={`w-full min-w-[960px] text-left text-sm ${loading ? "opacity-60" : ""}`}>
              <thead className="sticky top-0 bg-maroon-50 text-maroon-800">
                <tr>
                  {["Student", "Course", "Total", "Paid", "Pending", "Next due", "Status", "Reminder", ""].map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => {
                  const st = STATUS[r.status];
                  return (
                    <tr key={r.enrollmentId} className="border-t border-stone-100 hover:bg-stone-50">
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-slate-900">{r.student.name}</p>
                        <p className="text-xs text-slate-500">{r.student.phoneNumber}</p>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {r.course.name}
                        {isSuper && <span className="block text-xs text-slate-500">{r.branch.name}</span>}
                      </td>
                      <td className="px-3 py-2.5">{r.status === "NOT_SET" ? "-" : rupees(r.totalFee)}</td>
                      <td className="px-3 py-2.5 text-green-700">{r.status === "NOT_SET" ? "-" : rupees(r.paid)}</td>
                      <td className="px-3 py-2.5 font-medium">
                        {r.status === "NOT_SET" ? "-" : rupees(r.pending)}
                        {r.overdue > 0 && <span className="block text-xs font-normal text-red-600">{rupees(r.overdue)} overdue</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">{r.nextDue ? formatDate(r.nextDue) : "-"}</td>
                      <td className="px-3 py-2.5">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${st.cls}`}>{st.text}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        {r.pending > 0 ? (
                          <div>
                            <div className="flex gap-1.5">
                              <WhatsAppButton
                                compact
                                label="Student"
                                phone={r.student.phoneNumber}
                                name={r.student.name}
                                message={reminderMessage(r, "student")}
                                onOpen={() => reminderOpened(r)}
                              />
                              {r.student.parentPhoneNumber && (
                                <WhatsAppButton
                                  compact
                                  label="Parent"
                                  phone={r.student.parentPhoneNumber}
                                  name={`Parent of ${r.student.name}`}
                                  message={reminderMessage(r, "parent")}
                                  onOpen={() => reminderOpened(r)}
                                />
                              )}
                            </div>
                            {r.lastReminderAt && <p className="mt-1 text-xs text-slate-400">Last: {new Date(r.lastReminderAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" })}</p>}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => setOpen(r.enrollmentId)}>
                          {!isSuper ? "View" : r.status === "NOT_SET" ? "Set fee" : "Manage"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {data && data.total > PAGE_SIZE && (
          <div className="mt-3 flex items-center justify-end gap-3 text-sm text-slate-600">
            <span>
              Page {page} of {pages}
            </span>
            <Button size="sm" variant="outline" className="cursor-pointer" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft className="size-4" />
            </Button>
            <Button size="sm" variant="outline" className="cursor-pointer" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              <ChevronRight className="size-4" />
            </Button>
          </div>
        )}
      </div>

      {open && <FeeDetailModal enrollmentId={open} canEdit={isSuper} onClose={() => setOpen(null)} onChanged={load} />}
    </>
  );
};

export default FeeList;
