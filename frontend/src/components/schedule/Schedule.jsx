"use client";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errorText } from "../students/shared";

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => iso(new Date(Date.parse(s) + n * 86400000));
const mondayOf = (s) => addDays(s, -((new Date(s).getUTCDay() + 6) % 7));
const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const dayName = (s) => new Date(s).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" });

const field = "rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-black";
const btn = "rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-700 hover:bg-stone-100 disabled:opacity-50";
const main = "rounded-lg bg-[#5b1a2b] px-4 py-2 text-sm font-medium text-white disabled:opacity-50";
const blank = { lectureId: "", startTime: "", endTime: "", dates: [] };

// default time by batch type; weekend batches get none. Always editable.
const defaultTime = (batch = "") => {
  if (/sunday|weekend/i.test(batch)) return ["", ""];
  if (/morning/i.test(batch)) return ["08:00", "10:00"];
  if (/afternoon/i.test(batch)) return ["14:00", "16:00"];
  if (/evening/i.test(batch)) return ["18:15", "20:15"];
  return ["", ""];
};

const Schedule = () => {
  const [week, setWeek] = useState(() => mondayOf(todayIST()));
  const [rows, setRows] = useState([]);
  const [classes, setClasses] = useState([]);
  const [facultyId, setFacultyId] = useState("");
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api("get", "schedule", null, { from: week });
      setRows(data.data);
      setClasses(data.classes);
    } catch (err) {
      toast.error(errorText(err, "Could not load the schedule"));
    }
  }, [week]);
  useEffect(() => { load(); }, [load]);

  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const faculties = [...new Map(classes.map((c) => [c.facultyId, c.faculty])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const mine = (x) => !facultyId || x.facultyId === Number(facultyId);
  const reset = () => { setForm(blank); setEditId(null); };
  const changeWeek = (n) => { reset(); setWeek(addDays(week, n)); };

  const send = async (method, path, body) => {
    setBusy(true);
    try {
      const { data } = await api(method, path, body);
      if (data.added) toast.success(`${data.added} lecture(s) saved`);
      else if (!data.errors?.length && path === "schedule/copy-week") toast.info("Last week has no lectures to copy");
      data.errors?.forEach((m) => toast.error(m, { duration: 8000 }));
      data.warnings?.forEach((m) => toast.warning(m, { duration: 8000 }));
      if (data.added) reset();
      await load();
    } catch (err) {
      toast.error(errorText(err, "Could not save"));
    } finally {
      setBusy(false);
    }
  };

  const save = (e) => {
    e.preventDefault();
    if (!form.dates.length) return toast.error("Choose at least one day");
    if (editId) send("put", `schedule/${editId}`, { ...form, date: form.dates[0] });
    else send("post", "schedule", form);
  };

  const toggle = (d) =>
    setForm({ ...form, dates: editId ? [d] : form.dates.includes(d) ? form.dates.filter((x) => x !== d) : [...form.dates, d] });

  return (
    <div className="m-2 h-[91%] overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 text-black shadow-sm sm:p-6">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={btn} onClick={() => changeWeek(-7)}>← Previous</button>
        <span className="text-sm font-semibold">{dayName(week)} – {dayName(days[6])}</span>
        <button className={btn} onClick={() => changeWeek(7)}>Next →</button>
        <select className={field} value={facultyId} onChange={(e) => { setFacultyId(e.target.value); reset(); }}>
          <option value="">All faculty</option>
          {faculties.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <button className={btn} disabled={busy} onClick={() => send("post", "schedule/copy-week", { from: week, facultyId })}>
          Copy last week
        </button>
      </div>

      <form onSubmit={save} className="mb-5 space-y-3 rounded-xl border border-stone-200 p-4">
        <div className="flex flex-wrap gap-2">
          <select required className={`${field} min-w-0 max-w-full`} value={form.lectureId} onChange={(e) => {
            const [startTime, endTime] = defaultTime(classes.find((c) => String(c.id) === e.target.value)?.batch);
            setForm({ ...form, lectureId: e.target.value, startTime, endTime });
          }}>
            <option value="">Choose class (faculty, subject, batch, branch)</option>
            {classes.filter(mine).map((c) => <option key={c.id} value={c.id}>{c.faculty} · {c.label}</option>)}
          </select>
          <input required type="time" aria-label="Start time" className={field} value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
          <input required type="time" aria-label="End time" className={field} value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} />
        </div>
        <div className="flex flex-wrap gap-3">
          {days.map((d) => (
            <label key={d} className="flex items-center gap-1 text-sm">
              <input type="checkbox" checked={form.dates.includes(d)} onChange={() => toggle(d)} />
              {dayName(d)}
            </label>
          ))}
        </div>
        <div className="flex gap-2">
          <button className={main} disabled={busy}>{editId ? "Save changes" : "Add to schedule"}</button>
          {editId && <button type="button" className={btn} onClick={reset}>Cancel</button>}
        </div>
      </form>

      <div className="space-y-4">
        {days.map((d) => {
          const list = rows.filter((r) => r.date === d && mine(r));
          return (
            <section key={d}>
              <h3 className="mb-1 text-sm font-semibold text-slate-800">{dayName(d)}</h3>
              {!list.length && <p className="text-sm text-slate-400">No lectures</p>}
              {list.map((r) => (
                <div key={r.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm">
                  <span><b>{r.startTime}–{r.endTime}</b> · {r.faculty} · {r.subject} · {r.batch} · {r.course} · {r.branch}</span>
                  <span className="flex gap-2">
                    <button className={btn} onClick={() => { setEditId(r.id); setForm({ lectureId: String(r.lectureId), startTime: r.startTime, endTime: r.endTime, dates: [r.date] }); }}>Edit</button>
                    <button className={btn} disabled={busy} onClick={() => { reset(); send("delete", `schedule/${r.id}`); }}>Delete</button>
                  </span>
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default Schedule;
