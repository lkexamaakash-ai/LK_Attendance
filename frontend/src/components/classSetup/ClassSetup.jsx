"use client";
import { mainRoute } from "@/components/apiroute";
import axios from "axios";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";

const call = (method, path, data) => {
  const token = JSON.parse(localStorage.getItem("user")).data.token;
  return axios({ method, url: `${mainRoute}/api/${path}`, data, headers: { Authorization: `Bearer ${token}` } }).then((r) => r.data);
};
const blank = { subject: "", facultyId: "", from: "", to: "", total: "" };
const hhmm = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const field = "w-full min-w-0 rounded-md border bg-white px-2 py-2 text-sm text-black";
const btn = "rounded-md border px-2 py-1 text-xs";
const main = "rounded-md bg-[#5b1a2b] px-3 py-2 text-sm text-white";
const today = () => new Date().toLocaleDateString("en-CA");
const fail = (e) => toast.error(e?.response?.data?.message || "Could not do that. If it has items inside, delete them first.");

function Batch({ batch, faculty, allBatches }) {
  const [open, setOpen] = useState(false);
  const [classes, setClasses] = useState([]);
  const [empty, setEmpty] = useState([]);
  const [rows, setRows] = useState([]);
  const [startDate, setStartDate] = useState(today());
  const [form, setForm] = useState(null); // { type, lec, ...values }

  const load = () => call("get", `class-setup/${batch.id}`).then((r) => { setClasses(r.data); setEmpty(r.empty); }).catch(fail);
  const run = async (method, path, data, done) => {
    try {
      const res = await call(method, path, data);
      toast.success(done);
      setForm(null);
      load();
      return res;
    } catch (e) { fail(e); }
  };
  const edit = (i, k, v) => setRows(rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)));
  const set = (k, v) => setForm({ ...form, [k]: v });
  const iso = (d, t) => new Date(`${d}T${t}`).toISOString();

  const copyFrom = async (id) => {
    if (!id) return;
    try {
      const { data } = await call("get", `class-setup/${id}`);
      const live = data.filter((l) => !l.completedAt);
      if (!live.length) return toast.error("That batch has no running classes");
      setRows(live.map((l) => ({ subject: l.subject.name, facultyId: String(l.facultyId), from: hhmm(l.startTime), to: hhmm(l.endTime), total: l.TotalScheduled || "" })));
    } catch (e) { fail(e); }
  };

  const saveNew = async () => {
    if (!startDate || rows.some((r) => !r.subject.trim() || !r.facultyId || !r.from || !r.to || !r.total)) return toast.error("Fill every box");
    const res = await run("post", "class-setup", { batchId: batch.id, rows: rows.map((r) => ({ ...r, startDate, startTime: iso(startDate, r.from), endTime: iso(startDate, r.to) })) }, "Saved");
    if (!res) return;
    if (res.skipped.length) toast.info(`Already running, not changed: ${res.skipped.join(", ")}`);
    setRows([]);
  };

  const start = (type, lec) => setForm({ type, lec, facultyId: String(lec.facultyId), date: type === "edit" ? lec.StartDate.slice(0, 10) : today(), from: hhmm(lec.startTime), to: hhmm(lec.endTime), total: lec.TotalScheduled || "", all: false });

  const submit = () => {
    const { type, lec, facultyId, date, from, to, total, all } = form;
    if (type === "faculty") return run("post", `lecture/${lec.id}/change-faculty`, { newFacultyId: Number(facultyId), fromDate: date, applyToAllBatches: all }, "Faculty changed");
    if (type === "reset") return run("post", `lecture/reset-cycle/${lec.id}`, { startDate: date, startTime: from, endTime: to, totalScheduled: total }, "New cycle started");
    return run("put", `lecture/${lec.id}`, { facultyId: Number(facultyId), subjectId: lec.subjectId, batchId: batch.id, StartDate: date, startTime: iso(date, from), endTime: iso(date, to), TotalScheduled: total }, "Class updated");
  };

  const rename = (s) => {
    const name = window.prompt("Subject name", s.name);
    if (name?.trim()) run("put", `subject/${s.id}`, { name }, "Renamed");
  };
  const options = faculty.map((f) => <option key={f.id} value={f.id}>{f.name}</option>);

  return (
    <div className="border-l pl-3">
      <button type="button" className="py-1 text-sm font-medium" aria-expanded={open} onClick={() => { if (!open) load(); setOpen(!open); }}>{open ? "▾" : "▸"} {batch.name}</button>
      {open && (
        <div className="space-y-2 pb-3">
          {classes.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-2 border-b py-2 text-sm">
              <span className="min-w-32 font-medium">{l.subject.name}</span>
              <span className="min-w-32">{l.faculty.name}</span>
              <span>{hhmm(l.startTime)} to {hhmm(l.endTime)}</span>
              <span>{l.attendance.length} / {l.TotalScheduled ?? "-"}</span>
              {l.completedAt && <span className="text-green-700">Completed</span>}
              <span className="ml-auto flex flex-wrap gap-1">
                <button type="button" className={btn} onClick={() => rename(l.subject)}>Rename</button>
                <button type="button" className={btn} onClick={() => start("edit", l)}>Edit</button>
                {!l.completedAt && <button type="button" className={btn} onClick={() => start("faculty", l)}>Change faculty</button>}
                <button type="button" className={btn} onClick={() => start("reset", l)}>Reset cycle</button>
                <button type="button" className={btn} onClick={() => window.confirm(l.completedAt ? "Reopen this class?" : "Mark this class completed?") && run("post", `lecture/${l.id}/${l.completedAt ? "reopen" : "complete"}`, {}, "Done")}>{l.completedAt ? "Reopen" : "Complete"}</button>
                <button type="button" className={btn} onClick={() => window.confirm(`Delete the ${l.subject.name} class?`) && run("delete", `lecture/${l.id}`, undefined, "Deleted")}>Delete</button>
              </span>
              {form?.lec.id === l.id && (
                <div className="grid w-full grid-cols-2 gap-2 md:grid-cols-5">
                  {form.type !== "reset" && <select className={field} aria-label="Faculty" value={form.facultyId} onChange={(e) => set("facultyId", e.target.value)}>{options}</select>}
                  <input type="date" className={field} aria-label={form.type === "faculty" ? "From date" : "Start date"} value={form.date} onChange={(e) => set("date", e.target.value)} />
                  {form.type !== "faculty" && ["from", "to"].map((k) => <input key={k} type="time" className={field} aria-label={k} value={form[k]} onChange={(e) => set(k, e.target.value)} />)}
                  {form.type !== "faculty" && <input type="number" className={field} aria-label="Total lectures" value={form.total} onChange={(e) => set("total", e.target.value)} />}
                  {form.type === "faculty" && <label className="text-xs"><input type="checkbox" checked={form.all} onChange={(e) => set("all", e.target.checked)} /> Apply to all batches</label>}
                  <span className="flex gap-2"><button type="button" className={main} onClick={submit}>Save</button><button type="button" className={btn} onClick={() => setForm(null)}>Cancel</button></span>
                </div>
              )}
            </div>
          ))}
          {empty.map((s) => (
            <div key={s.id} className="flex items-center gap-2 text-sm">
              <span>{s.name} (no class yet)</span>
              <button type="button" className={btn} onClick={() => setRows([...rows, { ...blank, subject: s.name }])}>Set class</button>
              <button type="button" className={btn} onClick={() => window.confirm(`Delete ${s.name}?`) && run("delete", `class-setup/subject/${s.id}`, undefined, "Deleted")}>Delete</button>
            </div>
          ))}
          {rows.length > 0 && <label className="block text-sm">Start date <input type="date" className="rounded-md border bg-white px-2 py-1 text-black" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>}
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 md:grid-cols-[2fr_2fr_1fr_1fr_1fr_auto]">
              <input className={field} placeholder="Subject" aria-label="Subject" value={r.subject} onChange={(e) => edit(i, "subject", e.target.value)} />
              <select className={field} aria-label="Faculty" value={r.facultyId} onChange={(e) => edit(i, "facultyId", e.target.value)}><option value="">Faculty</option>{options}</select>
              <input type="time" className={field} aria-label="Start time" value={r.from} onChange={(e) => edit(i, "from", e.target.value)} />
              <input type="time" className={field} aria-label="End time" value={r.to} onChange={(e) => edit(i, "to", e.target.value)} />
              <input type="number" min="1" className={field} placeholder="Total lectures" aria-label="Total lectures" value={r.total} onChange={(e) => edit(i, "total", e.target.value)} />
              <button type="button" className={btn} onClick={() => setRows(rows.filter((_, n) => n !== i))}>Remove</button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} onClick={() => setRows([...rows, blank])}>+ Subject</button>
            <select className="rounded-md border bg-white px-2 py-1 text-xs text-black" aria-label="Copy from another batch" value="" onChange={(e) => copyFrom(e.target.value)}>
              <option value="">Copy from another batch</option>
              {allBatches.filter((b) => b.id !== batch.id).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
            </select>
            {rows.length > 0 && <button type="button" className={main} onClick={saveNew}>Save classes</button>}
            <button type="button" className={btn} onClick={() => { const name = window.prompt("Batch name", batch.name); if (name?.trim()) batch.act("put", `batch/${batch.id}`, { name: name.trim(), branchId: batch.courseId }); }}>Rename batch</button>
            <button type="button" className={btn} onClick={() => window.confirm(`Delete batch ${batch.name}?`) && batch.act("delete", `batch/${batch.id}`)}>Delete batch</button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ClassSetup() {
  const [tree, setTree] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [branchId, setBranchId] = useState("");

  const load = () => call("get", "class-setup/tree").then((r) => { setTree(r.data); setBranchId((id) => id || String(r.data[0]?.id || "")); }).catch(fail);
  useEffect(() => {
    load();
    call("get", "users/allusers").then((r) => setFaculty((r.data || r.users || r).filter((u) => u.role === "FACULTY" && u.isActive !== false))).catch(fail);
  }, []);

  const act = async (method, path, data) => {
    try { await call(method, path, data); toast.success("Done"); load(); } catch (e) { fail(e); }
  };
  const add = (title, path, extra) => {
    const name = window.prompt(title);
    if (name?.trim()) act("post", path, { name: name.trim(), ...extra });
  };
  const branch = tree.find((b) => String(b.id) === branchId);
  const allBatches = tree.flatMap((b) => b.courses.flatMap((c) => c.batches.map((x) => ({ id: x.id, label: `${b.name}, ${c.name}, ${x.name}` }))));

  return (
    <div className="h-[calc(100%-5rem)] space-y-3 overflow-y-auto p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select className="rounded-md border bg-white px-3 py-2 text-sm text-black" aria-label="Branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
          {tree.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        {branch && <button type="button" className={main} onClick={() => add("Course name", "courses", { branchId: branch.id })}>+ Course</button>}
      </div>
      {branch?.courses.map((c) => (
        <details key={c.id} className="rounded-md border bg-white p-3 text-black">
          <summary className="cursor-pointer font-semibold">{c.name}</summary>
          <div className="mt-2 space-y-1">
            {c.batches.map((b) => <Batch key={b.id} batch={{ ...b, act }} faculty={faculty} allBatches={allBatches} />)}
            <div className="flex flex-wrap gap-2 pt-2">
              <button type="button" className={btn} onClick={() => add("Batch name", "batch", { courseId: c.id })}>+ Batch</button>
              <button type="button" className={btn} onClick={() => { const name = window.prompt("Course name", c.name); if (name?.trim()) act("put", `courses/${c.id}`, { name: name.trim(), branchId: branch.id }); }}>Rename course</button>
              <button type="button" className={btn} onClick={() => window.confirm(`Delete course ${c.name}?`) && act("delete", `courses/${c.id}`)}>Delete course</button>
            </div>
          </div>
        </details>
      ))}
    </div>
  );
}
