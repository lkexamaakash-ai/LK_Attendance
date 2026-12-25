"use client";
import { Button } from "@/components/ui/button";
import QRCode from "qrcode";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import { api, errorText, inputClass } from "./shared";

const urlOf = (link) => `${window.location.origin}/join/${link.token}`;

// Registration links of the courses, and the submitted forms waiting for approval.
const Registrations = () => {
  const [branches, setBranches] = useState([]);
  const [courseId, setCourseId] = useState("");
  const [links, setLinks] = useState([]);
  const [rows, setRows] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const [qr, setQr] = useState(null); // { id, image }
  const [busy, setBusy] = useState(false);

  const fail = (err) => toast.error(errorText(err, "Something went wrong"));

  const loadRows = useCallback(async () => {
    try {
      const { data } = await api("get", "registrations");
      setRows(data.data);
    } catch (err) {
      fail(err);
    }
  }, []);

  const loadLinks = () => api("get", "registrations/links").then(({ data }) => setLinks(data.data)).catch(fail);

  useEffect(() => {
    api("get", "students/options").then(({ data }) => setBranches(data.data)).catch(fail);
    loadLinks();
    loadRows();
    const timer = setInterval(loadRows, 30 * 1000); // new forms appear by themselves
    return () => clearInterval(timer);
  }, [loadRows]);

  const createLink = async () => {
    if (!courseId) return toast.error("Please choose a course");
    try {
      await api("post", "registrations/links", { courseId: Number(courseId) });
      await loadLinks();
    } catch (err) {
      fail(err);
    }
  };

  const toggleLink = async (l) => {
    try {
      await api("put", `registrations/links/${l.id}`, { isActive: !l.isActive });
      await loadLinks();
    } catch (err) {
      fail(err);
    }
  };

  const copy = (l) =>
    navigator.clipboard
      .writeText(urlOf(l))
      .then(() => toast.success("Link copied"))
      .catch(() => toast.error("Could not copy. Please select the link and copy it."));

  const showQr = async (l) => {
    if (qr?.id === l.id) return setQr(null);
    setQr({ id: l.id, image: await QRCode.toDataURL(urlOf(l), { width: 260, margin: 2 }) });
  };

  const list = rows || [];
  const selected = list.filter((r) => picked.has(r.id)); // forms that are still waiting
  const allPicked = list.length > 0 && selected.length === list.length;

  const toggle = (id) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // sent in groups of 25, so a long list does not time out
  const act = async (kind, items) => {
    const word = kind === "approve" ? "Approve" : "Reject";
    if (!window.confirm(`${word} ${items.length} form(s)?`)) return;
    setBusy(true);
    let done = 0;
    const errors = [];
    try {
      for (let i = 0; i < items.length; i += 25) {
        const ids = items.slice(i, i + 25).map((r) => r.id);
        const { data } = await api("post", `registrations/${kind}`, { ids });
        done += data.data.approved ?? data.data.rejected;
        errors.push(...(data.data.errors || []));
      }
      toast.success(`${done} form(s) ${kind === "approve" ? "approved" : "rejected"}`);
    } catch (err) {
      fail(err);
    }
    if (errors.length) toast.error(`${errors.length} not added. ${errors[0].name}: ${errors[0].message}`);
    setPicked(new Set());
    await loadRows();
    setBusy(false);
  };

  return (
    <div className="m-2 h-[91%] space-y-5 overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-800">Registration links</h3>
        <div className="flex flex-wrap gap-2">
          <select className={`${inputClass} !w-72 max-w-full`} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">Select course</option>
            {branches.map((b) => (
              <optgroup key={b.id} label={b.name}>
                {b.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {b.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <Button className="cursor-pointer" onClick={createLink}>
            Create link
          </Button>
        </div>

        {links.map((l) => (
          <div key={l.id} className="rounded-lg border border-stone-200 p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">
                  {l.course} · {l.branch}
                  {!l.isActive && <span className="ml-2 text-xs text-red-700">Closed</span>}
                </p>
                <p className="break-all text-xs text-slate-500">{urlOf(l)}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => copy(l)}>
                  Copy
                </Button>
                <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => showQr(l)}>
                  QR code
                </Button>
                <Button size="sm" variant="outline" className="cursor-pointer" onClick={() => toggleLink(l)}>
                  {l.isActive ? "Close link" : "Open link"}
                </Button>
              </div>
            </div>
            {qr?.id === l.id && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr.image} alt={`QR code for ${l.course}`} className="mx-auto mt-2" />
            )}
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-sm font-semibold text-slate-800">Waiting for approval ({list.length})</h3>
          <Button size="sm" className="cursor-pointer" disabled={busy || !selected.length} onClick={() => act("approve", selected)}>
            Approve selected ({selected.length})
          </Button>
          <Button size="sm" variant="outline" className="cursor-pointer" disabled={busy || !list.length} onClick={() => act("approve", list)}>
            Approve all
          </Button>
          <Button size="sm" variant="outline" className="cursor-pointer text-red-600" disabled={busy || !selected.length} onClick={() => act("reject", selected)}>
            Reject selected
          </Button>
        </div>

        {!rows ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : !list.length ? (
          <EmptyState message="No new registrations" />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-stone-200">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-maroon-50 text-maroon-800">
                <tr>
                  <th className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allPicked}
                      onChange={() => setPicked(allPicked ? new Set() : new Set(list.map((r) => r.id)))}
                    />
                  </th>
                  {["Name", "Phone", "Parent's phone", "Course", "Email / Address"].map((h) => (
                    <th key={h} className="px-3 py-2 font-semibold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="border-t border-stone-100">
                    <td className="px-3 py-2">
                      <input type="checkbox" aria-label={`Select ${r.name}`} checked={picked.has(r.id)} onChange={() => toggle(r.id)} />
                    </td>
                    <td className="px-3 py-2 font-medium text-slate-900">{r.name}</td>
                    <td className="px-3 py-2">
                      {r.phoneNumber}
                      {r.alreadyRegistered && <span className="block text-xs text-red-700">Already registered</span>}
                    </td>
                    <td className="px-3 py-2">{r.parentPhoneNumber || "-"}</td>
                    <td className="px-3 py-2">
                      {r.course}
                      <span className="block text-xs text-slate-500">{r.branch}</span>
                    </td>
                    <td className="px-3 py-2 text-xs text-slate-500">{[r.email, r.address].filter(Boolean).join(" · ") || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default Registrations;
