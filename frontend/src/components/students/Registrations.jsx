"use client";
import { Button } from "@/components/ui/button";
import QRCode from "qrcode";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import { api, errorText, inputClass } from "./shared";

const joinUrl = () => `${window.location.origin}/join`;

// The common registration link, and the submitted forms waiting for approval.
const Registrations = ({ canShare }) => { // only the super admin gets the link
  const [url, setUrl] = useState("");
  const [isOpen, setIsOpen] = useState(null);
  const [rows, setRows] = useState(null);
  const [picked, setPicked] = useState(new Set());
  const [qr, setQr] = useState(""); // image of the QR code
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

  useEffect(() => {
    if (canShare)
      api("get", "registrations/status")
        .then(({ data }) => {
        setUrl(joinUrl());
        setIsOpen(data.data.isOpen);
      })
      .catch(fail);
    loadRows();
    const timer = setInterval(loadRows, 30 * 1000); // new forms appear by themselves
    return () => clearInterval(timer);
  }, [loadRows, canShare]);

  const toggleOpen = async () => {
    if (isOpen && !window.confirm("Close registration? Students will not be able to submit the form.")) return;
    try {
      const { data } = await api("put", "registrations/status", { isOpen: !isOpen });
      setIsOpen(data.data.isOpen);
    } catch (err) {
      fail(err);
    }
  };

  const copy = () =>
    navigator.clipboard
      .writeText(url)
      .then(() => toast.success("Link copied"))
      .catch(() => toast.error("Could not copy. Please select the link and copy it."));

  const showQr = async () => setQr(qr ? "" : await QRCode.toDataURL(url, { width: 260, margin: 2 }));

  const [branch, setBranch] = useState("");
  const [course, setCourse] = useState("");
  const [search, setSearch] = useState("");

  const all = rows || [];
  const countBy = (items, key) =>
    [...items.reduce((m, r) => m.set(r[key], (m.get(r[key]) || 0) + 1), new Map())].sort((a, b) => a[0].localeCompare(b[0]));
  const inBranch = all.filter((r) => !branch || r.branch === branch);
  const q = search.trim().toLowerCase();
  // what the filters show; selecting and approving work only on these
  const list = inBranch.filter(
    (r) => (!course || r.course === course) && (!q || r.name.toLowerCase().includes(q) || r.phoneNumber.includes(q))
  );
  const resetPicked = () => setPicked(new Set());
  const selected = list.filter((r) => picked.has(r.id)); // forms that are still waiting
  const allPicked = list.length > 0 && selected.length === list.length;

  const toggle = (id) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  // sent in groups of 25, so a long list does not time out
  const [isSuper, setIsSuper] = useState(false);
  useEffect(() => {
    const token = JSON.parse(localStorage.getItem("user")).data.token;
    setIsSuper(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "SUPER_ADMIN");
  }, []);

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
      {canShare && (
      <section className="rounded-lg border border-stone-200 p-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium text-slate-900">
              Registration link (same for every branch and course)
              {isOpen === false && <span className="ml-2 text-xs text-red-700">Closed</span>}
            </p>
            <p className="break-all text-xs text-slate-500">{url}</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="cursor-pointer" disabled={!url} onClick={copy}>
              Copy
            </Button>
            <Button size="sm" variant="outline" className="cursor-pointer" disabled={!url} onClick={showQr}>
              QR code
            </Button>
            <Button size="sm" variant="outline" className="cursor-pointer" disabled={isOpen === null} onClick={toggleOpen}>
              {isOpen === false ? "Open registration" : "Close registration"}
            </Button>
          </div>
        </div>
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt="QR code of the registration link" className="mx-auto mt-2" />
        )}
      </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-sm font-semibold text-slate-800">Waiting for approval ({list.length === all.length ? all.length : `${list.length} of ${all.length}`})</h3>
          {isSuper && <Button size="sm" className="cursor-pointer" disabled={busy || !selected.length} onClick={() => act("approve", selected)}>
            Approve selected ({selected.length})
          </Button>}
          {isSuper && <Button size="sm" variant="outline" className="cursor-pointer" disabled={busy || !list.length} onClick={() => act("approve", list)}>
            Approve all ({list.length})
          </Button>}
          <Button size="sm" variant="outline" className="cursor-pointer text-red-600" disabled={busy || !selected.length} onClick={() => act("reject", selected)}>
            Reject selected
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            aria-label="Branch"
            className={`${inputClass} !w-52`}
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value);
              setCourse("");
              resetPicked();
            }}
          >
            <option value="">All branches ({all.length})</option>
            {countBy(all, "branch").map(([name, n]) => (
              <option key={name} value={name}>
                {name} ({n})
              </option>
            ))}
          </select>
          <select
            aria-label="Course"
            className={`${inputClass} !w-72 max-w-full`}
            value={course}
            onChange={(e) => {
              setCourse(e.target.value);
              resetPicked();
            }}
          >
            <option value="">All courses ({inBranch.length})</option>
            {countBy(inBranch, "course").map(([name, n]) => (
              <option key={name} value={name}>
                {name} ({n})
              </option>
            ))}
          </select>
          <input
            className={`${inputClass} !w-64 max-w-full`}
            placeholder="Search name or phone"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              resetPicked();
            }}
          />
        </div>

        {!rows ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : !list.length ? (
          <EmptyState message={all.length ? "No forms match these filters" : "No new registrations"} />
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
