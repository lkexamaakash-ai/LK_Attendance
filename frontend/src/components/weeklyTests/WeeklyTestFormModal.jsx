"use client";
import { Button } from "@/components/ui/button";
import React, { useState } from "react";
import { toast } from "sonner";
import { Field, ModalShell, api, dateInput, errorText, inputClass, todayInput } from "../students/shared";

// Create a weekly test, or edit the name / date / batch / maximum marks of an existing one.
const WeeklyTestFormModal = ({ courses, test, defaultCourseId, onClose, onSaved }) => {
  const editing = !!test;
  const [form, setForm] = useState({
    courseId: test ? String(test.course.id) : defaultCourseId ? String(defaultCourseId) : "",
    batchId: test?.batch ? String(test.batch.id) : "",
    name: test?.name || "",
    testDate: test ? dateInput(test.testDate) : todayInput(),
    maxMarks: test ? String(test.maxMarks) : "",
  });
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const course = courses.find((c) => String(c.id) === form.courseId);

  const submit = async () => {
    if (!form.courseId) return toast.error("Please choose the course");
    if (!form.name.trim()) return toast.error("Please enter the test name, for example Week 3");
    if (!form.testDate) return toast.error("Please choose the test date");
    if (!(Number(form.maxMarks) > 0)) return toast.error("Maximum marks must be more than 0");
    try {
      setSaving(true);
      const body = {
        name: form.name.trim(),
        testDate: form.testDate,
        maxMarks: Number(form.maxMarks),
        batchId: form.batchId ? Number(form.batchId) : null,
      };
      if (editing) await api("put", `weeklyTests/${test.id}`, body);
      else await api("post", "weeklyTests", { ...body, courseId: Number(form.courseId) });
      toast.success(editing ? "Test updated" : "Test created");
      onSaved();
    } catch (err) {
      toast.error(errorText(err, "Could not save the test"));
      setSaving(false);
    }
  };

  return (
    <ModalShell title={editing ? "Edit test" : "New weekly test"} onClose={onClose}>
      <div className="grid gap-4 overflow-y-auto px-6 py-5 text-sm sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Course">
            <select className={inputClass} value={form.courseId} onChange={(e) => setForm((f) => ({ ...f, courseId: e.target.value, batchId: "" }))} disabled={editing}>
              <option value="">Select course</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.branchName}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Batch (optional)">
          <select className={inputClass} value={form.batchId} onChange={set("batchId")}>
            <option value="">All batches</option>
            {(course?.batches || []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Test name">
          <input className={inputClass} value={form.name} onChange={set("name")} placeholder="Week 3" maxLength={80} />
        </Field>
        <Field label="Test date">
          <input type="date" className={inputClass} value={form.testDate} onChange={set("testDate")} />
        </Field>
        <Field label="Maximum marks">
          <input className={inputClass} value={form.maxMarks} onChange={set("maxMarks")} inputMode="decimal" placeholder="50" />
        </Field>
        <p className="text-xs text-slate-500 sm:col-span-2">
          The students of the course are listed in the marks sheet. Present or Absent, marks and the WhatsApp messages
          are filled there.
        </p>
      </div>
      <div className="flex gap-3 border-t border-stone-100 px-6 py-4">
        <Button type="button" variant="outline" className="flex-1 cursor-pointer" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="button" className="flex-1 cursor-pointer" onClick={submit} disabled={saving}>
          {saving ? "Saving..." : editing ? "Save changes" : "Create test"}
        </Button>
      </div>
    </ModalShell>
  );
};

export default WeeklyTestFormModal;
