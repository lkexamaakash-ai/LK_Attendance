"use client";
import { Button } from "@/components/ui/button";
import React, { useState } from "react";
import { toast } from "sonner";
import { ModalShell, api, errorText, inputClass } from "../students/shared";

const todayInput = () => new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);

// Declares a lecture completed (it stops appearing in attendance lists after that day), or reopens it.
const LectureCompletionModal = ({ lecture, mode, onClose, onDone }) => {
  const [date, setDate] = useState(todayInput());
  const [busy, setBusy] = useState(false);
  const completing = mode === "complete";
  const startDay = lecture?.StartDate ? String(lecture.StartDate).slice(0, 10) : "";

  const submit = async () => {
    if (completing && !date) return toast.error("Please choose the completion date");
    try {
      setBusy(true);
      await api("post", `lecture/${lecture.id}/${completing ? "complete" : "reopen"}`, completing ? { date } : {});
      toast.success(completing ? "Lecture marked as completed" : "Lecture reopened");
      onDone?.();
    } catch (err) {
      toast.error(errorText(err, completing ? "Could not complete the lecture" : "Could not reopen the lecture"));
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title={completing ? "Mark lecture as completed" : "Reopen lecture"}
      subtitle={`${lecture.subject?.name || ""} · ${lecture.faculty?.name || ""}`}
      onClose={onClose}
    >
      <div className="space-y-4 px-6 py-5 text-sm text-slate-700">
        {completing ? (
          <>
            <p>
              After this date the lecture will no longer appear in attendance lists. The attendance and salary already
              recorded stay as they are. You can reopen it later if needed.
            </p>
            <label className="block font-medium">
              Completed on
              <input
                type="date"
                className={`${inputClass} mt-1`}
                value={date}
                min={startDay || undefined}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
          </>
        ) : (
          <p>
            This lecture was completed on <b>{String(lecture.completedAt || "").slice(0, 10)}</b>. Reopening it makes it
            appear again in attendance lists.
          </p>
        )}
      </div>
      <div className="flex gap-3 border-t border-stone-100 px-6 py-4">
        <Button type="button" variant="outline" className="flex-1 cursor-pointer" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="button" onClick={submit} disabled={busy} className="flex-1 cursor-pointer">
          {busy ? "Saving..." : completing ? "Mark as completed" : "Reopen"}
        </Button>
      </div>
    </ModalShell>
  );
};

export default LectureCompletionModal;
