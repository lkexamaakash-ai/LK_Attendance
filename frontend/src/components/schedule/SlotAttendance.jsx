"use client";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errorText } from "../students/shared";
import ExtraLecture from "./ExtraLecture";

const field = "rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-black";
const btn = "rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-700 hover:bg-stone-100";
const main = "rounded-lg bg-[#5b1a2b] px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
const labels = { CONDUCTED: "Conducted", CANCELLED: "Cancelled", MISSED: "Pre cancelled" };

// faculty attendance, marked against the day's schedule
const SlotAttendance = ({ onBack }) => {
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [extra, setExtra] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api("get", "schedule", null, { from: date });
      setRows(data.data.filter((r) => r.date === date));
    } catch (err) {
      toast.error(errorText(err, "Could not load the schedule"));
    }
  }, [date]);
  useEffect(() => { setForm(null); load(); }, [load]);

  const save = async (r) => {
    const at = (t) => new Date(`${date}T${t}:00+05:30`).toISOString();
    if (!form.in || !form.out || (form.status === "CONDUCTED" && form.out <= form.in)) return toast.error("Check the in and out time");
    setBusy(true);
    try {
      await api("post", "attendance/lecture/attendance", {
        lectureId: r.lectureId, date, status: form.status, comment: form.comment,
        actualStartTime: at(form.in), actualEndTime: at(form.out),
        plannedStart: at(r.startTime), plannedEnd: at(r.endTime),
      });
      toast.success("Attendance marked");
      setForm(null);
      await load();
    } catch (err) {
      toast.error(errorText(err, "Could not mark attendance"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="m-2 h-[91%] overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 text-black shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={btn} onClick={onBack}>Back</button>
        <input type="date" aria-label="Date" className={field} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button className={btn} onClick={() => setExtra(true)}>Extra lecture</button>
      </div>
      {extra && <ExtraLecture date={date} onClose={() => { setExtra(false); load(); }} />}
      {!rows.length && <p className="text-sm text-stone-500">No lectures are scheduled on this date. Add them in Schedule.</p>}
      {rows.map((r) => (
        <div key={r.id} className="mb-2 rounded-lg border border-stone-200 px-3 py-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span><b>{r.startTime}–{r.endTime}</b> {r.faculty}, {r.subject}, {r.batch}, {r.course}, {r.branch}</span>
            {r.marked ? (
              <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800">{labels[r.marked]}</span>
            ) : (
              <button className={btn} onClick={() => setForm({ id: r.id, status: "CONDUCTED", in: r.startTime, out: r.endTime, comment: "" })}>Mark</button>
            )}
          </div>
          {form?.id === r.id && !r.marked && (
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <select aria-label="Status" className={field} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {Object.entries(labels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              {form.status === "CONDUCTED" && ["in", "out"].map((k) => (
                <label key={k} className="text-xs text-stone-500">{k === "in" ? "In time" : "Out time"}
                  <input type="time" className={`${field} block`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
                </label>
              ))}
              <input className={field} placeholder="Comment" value={form.comment} onChange={(e) => setForm({ ...form, comment: e.target.value })} />
              <button className={main} disabled={busy} onClick={() => save(r)}>Save</button>
              <button className={btn} onClick={() => setForm(null)}>Cancel</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default SlotAttendance;
