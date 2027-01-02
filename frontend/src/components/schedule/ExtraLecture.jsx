"use client";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errorText } from "../students/shared";

const field = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-black";
const labels = { CONDUCTED: "Conducted", CANCELLED: "Cancelled", MISSED: "Pre cancelled" };

// a lecture that is not in the schedule: its fixed time is entered here, late penalty applies as usual
const ExtraLecture = ({ date: initialDate, onClose }) => {
  const [classes, setClasses] = useState(null);
  const [own, setOwn] = useState(null);
  const [form, setForm] = useState({ date: initialDate, branch: "", faculty: "", lectureId: "", status: "CONDUCTED", from: "", to: "", in: "", out: "", comment: "" });
  const [busy, setBusy] = useState(false);
  const set = (values) => setForm((f) => ({ ...f, ...values }));

  useEffect(() => {
    const me = JSON.parse(localStorage.getItem("user")).data.user;
    if (me.role === "BRANCH_ADMIN") setOwn(String(me.branchId));
    api("get", "lecture")
      .then(({ data }) => setClasses(data.data.filter((l) => !l.completedAt && l.faculty.isActive !== false)))
      .catch((err) => toast.error(errorText(err, "Could not load the classes")));
  }, []);

  const branchId = own || form.branch;
  const inBranch = (classes || []).filter((l) => String(l.batch.course.branchId) === branchId);
  const branches = [...new Map((classes || []).map((l) => [String(l.batch.course.branchId), l.batch.course.branch.name]))];
  const faculty = [...new Map(inBranch.map((l) => [String(l.facultyId), l.faculty.name]))].sort((a, b) => a[1].localeCompare(b[1]));
  const mine = inBranch.filter((l) => String(l.facultyId) === form.faculty);

  const save = async (e) => {
    e.preventDefault();
    const conducted = form.status === "CONDUCTED";
    if (form.to <= form.from || (conducted && form.out <= form.in)) return toast.error("End time must be after start time");
    const at = (t) => new Date(`${form.date}T${t}:00+05:30`).toISOString();
    setBusy(true);
    try {
      const { data } = await api("post", "attendance/lecture/attendance", {
        lectureId: Number(form.lectureId), date: form.date, status: form.status, comment: form.comment,
        plannedStart: at(form.from), plannedEnd: at(form.to),
        actualStartTime: at(conducted ? form.in : form.from), actualEndTime: at(conducted ? form.out : form.to),
      });
      toast.success(`Saved. Payout: ₹${data.data.payout}`);
      onClose();
    } catch (err) {
      toast.error(errorText(err, "Could not mark attendance"));
    } finally {
      setBusy(false);
    }
  };

  const select = (label, value, onChange, options) => (
    <label className="block text-sm font-medium">{label}
      <select required className={`${field} mt-1`} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose</option>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3">
      <form onSubmit={save} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-5 text-black shadow-2xl">
        <h2 className="text-lg font-semibold text-[#5b1a2b]">Extra lecture</h2>
        <label className="block text-sm font-medium">Date
          <input required type="date" className={`${field} mt-1`} value={form.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        {!own && select("Branch", form.branch, (branch) => set({ branch, faculty: "", lectureId: "" }), branches)}
        {select("Faculty", form.faculty, (v) => set({ faculty: v, lectureId: "" }), faculty)}
        {select("Class", form.lectureId, (lectureId) => set({ lectureId }), mine.map((l) => [l.id, `${l.subject.name}, ${l.batch.name}, ${l.batch.course.name}`]))}
        {select("Status", form.status, (status) => set({ status }), Object.entries(labels))}
        <div className="grid grid-cols-2 gap-3">
          {["from", "to"].map((k) => (
            <label key={k} className="block text-sm font-medium">{k === "from" ? "Fixed start" : "Fixed end"}
              <input required type="time" className={`${field} mt-1`} value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
            </label>
          ))}
        </div>
        {form.status === "CONDUCTED" && (
          <div className="grid grid-cols-2 gap-3">
            {["in", "out"].map((k) => (
              <label key={k} className="block text-sm font-medium">{k === "in" ? "In time" : "Out time"}
                <input required type="time" className={`${field} mt-1`} value={form[k]} onChange={(e) => set({ [k]: e.target.value })} />
              </label>
            ))}
          </div>
        )}
        <input className={field} placeholder="Comment" value={form.comment} onChange={(e) => set({ comment: e.target.value })} />
        {!classes && <p className="text-sm text-stone-500">Loading classes…</p>}
        <div className="flex gap-2">
          <button type="button" className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm" onClick={onClose}>Cancel</button>
          <button disabled={busy} className="flex-1 rounded-lg bg-[#5b1a2b] px-3 py-2 text-sm font-medium text-white disabled:opacity-50">Save</button>
        </div>
      </form>
    </div>
  );
};

export default ExtraLecture;
