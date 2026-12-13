"use client";
import { Button } from "@/components/ui/button";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, ModalShell, api, errorText, inputClass, todayInput } from "../students/shared";

// Hands a running lecture over to another faculty from a chosen date.
// The old faculty keeps what is already conducted; the new faculty gets the lectures that are left.
const ChangeFacultyModal = ({ lecture, onClose, onDone }) => {
  const [faculties, setFaculties] = useState([]);
  const [newFacultyId, setNewFacultyId] = useState("");
  const [fromDate, setFromDate] = useState(todayInput());
  const [applyAll, setApplyAll] = useState(false);
  const [review, setReview] = useState(null); // preview rows, once "Review" was pressed
  const [busy, setBusy] = useState(false);

  const branchId = lecture?.batch?.course?.branchId;

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await api("get", "users/allusers");
        const list = (data.data || []).filter(
          (u) =>
            u.role === "FACULTY" &&
            u.isActive !== false &&
            u.id !== lecture.facultyId &&
            (!branchId || u.facultyBranches?.some((fb) => fb.branchId === branchId)),
        );
        setFaculties(list);
      } catch (err) {
        toast.error(errorText(err, "Could not load the faculty list"));
      }
    };
    load();
  }, [lecture.facultyId, branchId]);

  // any change in the form invalidates the preview
  const touch = (fn) => (e) => {
    setReview(null);
    fn(e);
  };

  const call = (preview) =>
    api("post", `lecture/${lecture.id}/change-faculty`, {
      newFacultyId: Number(newFacultyId),
      fromDate,
      applyToAllBatches: applyAll,
      preview,
    });

  const checkForm = () => {
    if (!newFacultyId) return toast.error("Please choose the new faculty"), false;
    if (!fromDate) return toast.error("Please choose the date from which the new faculty starts"), false;
    return true;
  };

  const doReview = async () => {
    if (!checkForm()) return;
    try {
      setBusy(true);
      const { data } = await call(true);
      setReview(data.data.items);
    } catch (err) {
      toast.error(errorText(err, "Could not prepare the change"));
    } finally {
      setBusy(false);
    }
  };

  const doConfirm = async () => {
    try {
      setBusy(true);
      await call(false);
      toast.success("Faculty changed");
      onDone?.();
    } catch (err) {
      toast.error(errorText(err, "Could not change the faculty"));
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title="Change Faculty"
      subtitle={`${lecture.subject?.name || ""} · ${lecture.batch?.name || ""} · now ${lecture.faculty?.name || ""}`}
      onClose={onClose}
    >
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 text-sm text-slate-700">
        <Field label="New faculty">
          <select className={inputClass} value={newFacultyId} onChange={touch((e) => setNewFacultyId(e.target.value))}>
            <option value="">Select faculty</option>
            {faculties.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="New faculty starts from">
          <input
            type="date"
            className={inputClass}
            value={fromDate}
            onChange={touch((e) => setFromDate(e.target.value))}
          />
        </Field>

        <label className="flex cursor-pointer items-start gap-2">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-maroon-700"
            checked={applyAll}
            onChange={touch((e) => setApplyAll(e.target.checked))}
          />
          <span>
            Same faculty for all batches of this subject (for example Morning, Afternoon and Evening)
            <span className="block text-xs text-slate-500">
              Leave unticked to change only this one lecture.
            </span>
          </span>
        </label>

        <p className="rounded-lg bg-stone-50 p-3 text-xs text-slate-600">
          Lectures already conducted stay with {lecture.faculty?.name}. The new faculty gets the lectures that are
          left (total minus conducted), so the count carries on from where it stopped.
        </p>

        {review && (
          <div className="rounded-lg border border-maroon-100">
            <p className="border-b border-maroon-100 bg-maroon-50 px-3 py-2 font-medium text-maroon-800">
              {review.length === 1 ? "This lecture will change:" : `These ${review.length} lectures will change:`}
            </p>
            <ul className="divide-y divide-stone-100">
              {review.map((r) => (
                <li key={r.id} className="px-3 py-2">
                  <b>{r.subject}</b> · {r.batch}: {r.fromFaculty} → {r.toFaculty}
                  <span className="block text-xs text-slate-500">
                    {r.mode === "REASSIGN"
                      ? "No attendance yet, so the whole lecture moves to the new faculty."
                      : `${r.conducted} conducted stay with ${r.fromFaculty}${
                          r.remaining == null ? "" : `, ${r.remaining} left go to ${r.toFaculty}`
                        }.`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="flex gap-3 border-t border-stone-100 px-6 py-4">
        <Button type="button" variant="outline" className="flex-1 cursor-pointer" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        {review ? (
          <Button type="button" onClick={doConfirm} disabled={busy} className="flex-1 cursor-pointer">
            {busy ? "Saving..." : "Confirm change"}
          </Button>
        ) : (
          <Button type="button" onClick={doReview} disabled={busy} className="flex-1 cursor-pointer">
            {busy ? "Checking..." : "Review"}
          </Button>
        )}
      </div>
    </ModalShell>
  );
};

export default ChangeFacultyModal;
