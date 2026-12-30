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
const field = "w-full min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-black focus:border-[#5b1a2b] focus:outline-none";
const btn = "rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100";
const item = "block w-full px-4 py-2 text-left text-sm hover:bg-stone-100";
const card = "rounded-2xl border border-stone-200 bg-white shadow-sm";
const cols = "md:grid-cols-[1.4fr_1.2fr_1fr_1.2fr_40px]";
const main = "rounded-lg bg-[#5b1a2b] px-4 py-2 text-sm font-medium text-white hover:bg-[#461421]";
const today = () => new Date().toLocaleDateString("en-CA");
const fail = (e) => toast.error(e?.response?.data?.message || "Could not do that. If it has items inside, delete them first.");

// in-app box instead of the browser popup. Resolves to the typed text (or true), and null on cancel
const popup = (title, value) =>
  new Promise((resolve) => {
    const make = (tag, className, props) => Object.assign(document.createElement(tag), { className, ...props });
    const box = make("dialog", "m-auto w-[min(92vw,380px)] rounded-2xl bg-white p-0 text-black shadow-2xl backdrop:bg-black/40");
    const form = make("form", "space-y-4 p-5", { method: "dialog" });
    const input = value === undefined ? null : make("input", field, { value, required: true, maxLength: 100 });
    const danger = title.startsWith("Delete");
    const cancel = make("button", btn, { type: "button", textContent: "Cancel" });
    const ok = make("button", danger ? "rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white" : main, { textContent: danger ? "Delete" : input ? "Save" : "Yes" });
    const bar = make("div", "flex justify-end gap-2");
    bar.append(cancel, ok);
    form.append(make("p", "text-base font-semibold", { textContent: title }), ...(input ? [input] : []), bar);
    box.append(form);
    let result = null;
    form.onsubmit = () => { result = input ? input.value : true; };
    cancel.onclick = () => box.close();
    box.onclose = () => { box.remove(); resolve(result); };
    document.body.append(box);
    box.showModal();
    input?.select();
  });

// only the super admin adds or edits courses, batches and subjects
const useIsSuper = () => {
  const [isSuper, setIsSuper] = useState(false);
  useEffect(() => {
    const token = JSON.parse(localStorage.getItem("user")).data.token;
    setIsSuper(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "SUPER_ADMIN");
  }, []);
  return isSuper;
};

function Batch({ batch, faculty, allBatches }) {
  const isSuper = useIsSuper();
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
  useEffect(() => { load(); }, []);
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
    const full = (r) => r.facultyId && r.from && r.to && r.total;
    if (!startDate || rows.some((r) => !r.subject.trim() || (r.facultyId ? !full(r) : !isSuper))) return toast.error("Fill every box");
    const res = await run("post", "class-setup", { batchId: batch.id, rows: rows.map((r) => (r.facultyId ? { ...r, startDate, startTime: iso(startDate, r.from), endTime: iso(startDate, r.to) } : { subject: r.subject })) }, "Saved");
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

  const rename = async (s) => {
    const name = await popup("Subject name", s.name);
    if (name?.trim()) run("put", `subject/${s.id}`, { name }, "Renamed");
  };
  const options = faculty.map((f) => <option key={f.id} value={f.id}>{f.name}</option>);

  const menu = (e, fn) => { e.currentTarget.closest("details").open = false; fn(); };

  return (
    <div className="space-y-4">
      <div className={`${card} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div>
          <p className="text-xs text-stone-500">{batch.course}</p>
          <h2 className="text-lg font-semibold text-stone-900">{batch.name} batch</h2>
        </div>
        {isSuper && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={async () => { const name = await popup("Batch name", batch.name); if (name?.trim()) batch.act("put", `batch/${batch.id}`, { name: name.trim(), branchId: batch.courseId }); }}>Rename batch</button>
          <button type="button" className={btn} onClick={async () => (await popup(`Delete batch ${batch.name}?`)) && batch.act("delete", `batch/${batch.id}`)}>Delete batch</button>
          <button type="button" className={main} onClick={() => setRows([...rows, blank])}>+ Add subject</button>
        </div>
        )}
      </div>

      <div className={card}>
        <div className={`hidden gap-3 rounded-t-2xl bg-[#fbf1f2] px-4 py-3 text-xs font-semibold text-[#5b1a2b] md:grid ${cols}`}>
          <span>Subject</span><span>Faculty</span><span>Time</span><span>Lectures done</span><span />
        </div>
        {classes.length === 0 && <p className="p-6 text-center text-sm text-stone-500">No classes yet. Add a subject or copy from another batch.</p>}
        {classes.map((l) => (
          <div key={l.id} className="border-t border-stone-100 px-4 py-3 text-sm text-stone-800">
            <div className={`grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 ${cols}`}>
              <span className="font-semibold">{l.subject.name}{l.completedAt && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">Completed</span>}</span>
              <span className="col-start-1 md:col-start-auto">{l.faculty.name}</span>
              <span className="col-start-1 text-stone-600 md:col-start-auto">{hhmm(l.startTime)} to {hhmm(l.endTime)}</span>
              <span className="col-start-1 flex items-center gap-2 md:col-start-auto">
                <span className="h-1.5 w-24 overflow-hidden rounded-full bg-stone-200"><span className="block h-full bg-[#d4a843]" style={{ width: `${Math.min(100, (l.attendance.length / (l.TotalScheduled || 1)) * 100)}%` }} /></span>
                {l.attendance.length} / {l.TotalScheduled ?? "-"}
              </span>
              <details className={`${!isSuper && l.completedAt ? "invisible " : ""}relative col-start-2 row-start-1 justify-self-end md:col-start-auto md:row-start-auto`}>
                <summary className="cursor-pointer list-none rounded-lg px-3 py-1 text-lg hover:bg-stone-100" aria-label={`Actions for ${l.subject.name}`}>⋮</summary>
                <div className="absolute right-0 z-20 w-44 overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-lg">
                  {isSuper && <button type="button" className={item} onClick={(e) => menu(e, () => start("edit", l))}>Edit class</button>}
                  {isSuper && <button type="button" className={item} onClick={(e) => menu(e, () => rename(l.subject))}>Rename subject</button>}
                  {!l.completedAt && <button type="button" className={item} onClick={(e) => menu(e, () => start("faculty", l))}>Change faculty</button>}
                  {isSuper && <button type="button" className={item} onClick={(e) => menu(e, () => start("reset", l))}>Reset cycle</button>}
                  {isSuper && <button type="button" className={item} onClick={(e) => menu(e, async () => (await popup(l.completedAt ? "Reopen this class?" : "Mark this class completed?")) && run("post", `lecture/${l.id}/${l.completedAt ? "reopen" : "complete"}`, {}, "Done"))}>{l.completedAt ? "Reopen" : "Mark completed"}</button>}
                  {isSuper && <button type="button" className={`${item} text-red-700`} onClick={(e) => menu(e, async () => (await popup(`Delete the ${l.subject.name} class?`)) && run("delete", `lecture/${l.id}`, undefined, "Deleted"))}>Delete</button>}
                </div>
              </details>
            </div>
              {form?.lec.id === l.id && (
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-stone-50 p-3 md:grid-cols-5">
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
      </div>

          {empty.map((s) => (
            <div key={s.id} className="flex items-center gap-2 text-sm">
              <span>{s.name} (no class yet)</span>
              <button type="button" className={btn} onClick={() => setRows([...rows, { ...blank, subject: s.name }])}>Assign faculty</button>
              {isSuper && <button type="button" className={btn} onClick={async () => (await popup(`Delete ${s.name}?`)) && run("delete", `class-setup/subject/${s.id}`, undefined, "Deleted")}>Delete</button>}
            </div>
          ))}
      {rows.length > 0 && (
        <div className={`${card} space-y-3 p-4`}>
          <label className="flex items-center gap-2 text-sm font-medium text-stone-700">Start date <input type="date" className={`${field} max-w-44`} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></label>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 md:grid-cols-[2fr_2fr_1fr_1fr_1fr_auto]">
              <input className={field} placeholder="Subject" aria-label="Subject" readOnly={!isSuper} value={r.subject} onChange={(e) => edit(i, "subject", e.target.value)} />
              <select className={field} aria-label="Faculty" value={r.facultyId} onChange={(e) => edit(i, "facultyId", e.target.value)}><option value="">Faculty</option>{options}</select>
              <input type="time" className={field} aria-label="Start time" value={r.from} onChange={(e) => edit(i, "from", e.target.value)} />
              <input type="time" className={field} aria-label="End time" value={r.to} onChange={(e) => edit(i, "to", e.target.value)} />
              <input type="number" min="1" className={field} placeholder="Lectures" aria-label="Total lectures" value={r.total} onChange={(e) => edit(i, "total", e.target.value)} />
              <button type="button" className={btn} onClick={() => setRows(rows.filter((_, n) => n !== i))}>Remove</button>
            </div>
          ))}
          <button type="button" className={main} onClick={saveNew}>Save classes</button>
        </div>
      )}

      {isSuper && (
      <select className={`${field} max-w-sm`} aria-label="Copy from another batch" value="" onChange={(e) => copyFrom(e.target.value)}>
        <option value="">Copy classes from another batch</option>
        {allBatches.filter((b) => b.id !== batch.id).map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
      </select>
      )}
    </div>
  );
}

export default function ClassSetup() {
  const isSuper = useIsSuper();
  const [tree, setTree] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [branchId, setBranchId] = useState("");
  const [batchId, setBatchId] = useState(null);

  const load = () => call("get", "class-setup/tree").then((r) => { setTree(r.data); setBranchId((id) => id || String(r.data[0]?.id || "")); }).catch(fail);
  useEffect(() => {
    load();
    call("get", "users/allusers").then((r) => setFaculty((r.data || r.users || r).filter((u) => u.role === "FACULTY" && u.isActive !== false))).catch(fail);
  }, []);

  const act = async (method, path, data) => {
    try { await call(method, path, data); toast.success("Done"); load(); } catch (e) { fail(e); }
  };
  const add = async (title, path, extra) => {
    const name = await popup(title, "");
    if (name?.trim()) act("post", path, { name: name.trim(), ...extra });
  };
  const branch = tree.find((b) => String(b.id) === branchId);
  const allBatches = tree.flatMap((b) => b.courses.flatMap((c) => c.batches.map((x) => ({ id: x.id, label: `${b.name}, ${c.name}, ${x.name}` }))));

  const selected = branch?.courses.flatMap((c) => c.batches.map((b) => ({ ...b, course: c.name, act }))).find((b) => b.id === batchId);

  const batchCount = branch?.courses.reduce((n, c) => n + c.batches.length, 0) ?? 0;

  if (selected) {
    return (
      <div className="h-[calc(100%-5rem)] space-y-4 overflow-y-auto p-4">
        <button type="button" className={btn} onClick={() => setBatchId(null)}>← All courses in {branch.name}</button>
        <Batch key={selected.id} batch={selected} faculty={faculty} allBatches={allBatches} />
      </div>
    );
  }

  return (
    <div className="h-[calc(100%-5rem)] space-y-5 overflow-y-auto p-4">
      <nav className="flex flex-wrap gap-1 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-sm" aria-label="Branches">
        {tree.map((b) => (
          <button type="button" key={b.id} aria-pressed={String(b.id) === branchId} onClick={() => setBranchId(String(b.id))} className={String(b.id) === branchId ? "rounded-xl bg-[#5b1a2b] px-4 py-2 text-sm font-semibold text-white shadow" : "rounded-xl px-4 py-2 text-sm font-medium text-stone-600 hover:bg-[#fbf1f2]"}>{b.name}</button>
        ))}
      </nav>

      {branch && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-stone-900">{branch.name}</h2>
            <p className="text-sm text-stone-500">{branch.courses.length} courses, {batchCount} batches</p>
          </div>
          {isSuper && <button type="button" className={main} onClick={() => add("Course name", "courses", { branchId: branch.id })}>+ New course</button>}
        </div>
      )}

      <div className="grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {branch?.courses.map((c) => (
          <article key={c.id} className="rounded-2xl border border-t-4 border-stone-200 border-t-[#d4a843] bg-white p-4 shadow-sm transition hover:shadow-md">
            <div className="mb-3 flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#fbf1f2] text-base font-bold text-[#5b1a2b]">{c.name.charAt(0)}</span>
              <h3 className="min-w-0 flex-1 text-sm font-semibold text-stone-900">{c.name}</h3>
              {isSuper && <details className="relative">
                <summary className="cursor-pointer list-none rounded-lg px-2 text-lg text-stone-400 hover:bg-stone-100" aria-label={`Actions for ${c.name}`}>⋮</summary>
                <div className="absolute right-0 z-20 w-40 rounded-xl border border-stone-200 bg-white py-1 text-black shadow-lg">
                  <button type="button" className={item} onClick={async () => { const name = await popup("Course name", c.name); if (name?.trim()) act("put", `courses/${c.id}`, { name: name.trim(), branchId: branch.id }); }}>Rename course</button>
                  <button type="button" className={`${item} text-red-700`} onClick={async () => (await popup(`Delete course ${c.name}?`)) && act("delete", `courses/${c.id}`)}>Delete course</button>
                </div>
              </details>}
            </div>
            <div className="space-y-1.5">
              {c.batches.map((b) => (
                <button type="button" key={b.id} onClick={() => setBatchId(b.id)} className="flex w-full items-center justify-between rounded-xl bg-stone-50 px-3 py-2.5 text-sm font-medium text-stone-700 hover:bg-[#5b1a2b] hover:text-white">
                  {b.name}<span aria-hidden="true">→</span>
                </button>
              ))}
              {isSuper && <button type="button" className="w-full rounded-xl border border-dashed border-stone-300 px-3 py-2 text-xs font-medium text-stone-500 hover:border-[#5b1a2b] hover:text-[#5b1a2b]" onClick={() => add("Batch name", "batch", { courseId: c.id })}>+ Add batch</button>}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
