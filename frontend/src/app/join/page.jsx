"use client";
import { mainRoute } from "@/components/apiroute";
import { Field, errorText, inputClass } from "@/components/students/shared";
import { Button } from "@/components/ui/button";
import axios from "axios";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";

const empty = { branchId: "", courseId: "", name: "", phoneNumber: "", parentPhoneNumber: "", email: "", address: "" };
const digits = (v) => v.replace(/\D/g, "").slice(0, 10);

// Public page (one common link): a student picks branch and course and fills their details. No login.
const JoinPage = () => {
  const url = `${mainRoute}/api/registrations/form`;
  const [branches, setBranches] = useState(null);
  const [closed, setClosed] = useState("");
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    axios
      .get(url)
      .then(({ data }) => {
        if (data.data.length) setBranches(data.data);
        else setClosed("Registration is closed at the moment.");
      })
      .catch((err) => setClosed(errorText(err, "Could not open the form. Please check your internet and reload.")));
  }, [url]);

  const set = (key, clean = (v) => v) => (e) => setForm((p) => ({ ...p, [key]: clean(e.target.value) }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.courseId) return toast.error("Please choose your branch and course");
    if (!form.name.trim()) return toast.error("Please enter your name");
    if (form.phoneNumber.length !== 10) return toast.error("Phone number must be 10 digits");
    if (form.parentPhoneNumber.length !== 10) return toast.error("Parent's phone number must be 10 digits");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return toast.error("Please enter a valid email");
    try {
      setBusy(true);
      await axios.post(url, form);
      setDone(true);
    } catch (err) {
      toast.error(errorText(err, "Could not submit. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-start justify-center bg-app p-4 sm:items-center">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-maroon-800">LK Academy · Student Registration</h1>
        {closed ? (
          <p className="mt-4 text-sm text-red-700">{closed}</p>
        ) : !branches ? (
          <p className="mt-4 text-sm text-slate-500">Loading...</p>
        ) : done ? (
          <p className="mt-4 text-sm text-emerald-700">
            Thank you, {form.name}. Your details are submitted and will be added after approval.
          </p>
        ) : (
          <form onSubmit={submit} className="mt-1 flex flex-col gap-3">
            <Field label="Branch *">
              <select
                className={inputClass}
                value={form.branchId}
                onChange={(e) => setForm((p) => ({ ...p, branchId: e.target.value, courseId: "" }))}
              >
                <option value="">Select your branch</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Course *">
              <select className={inputClass} value={form.courseId} onChange={set("courseId")} disabled={!form.branchId}>
                <option value="">Select your course</option>
                {(branches.find((b) => String(b.id) === form.branchId)?.courses || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Full name *">
              <input className={inputClass} value={form.name} onChange={set("name")} maxLength={100} />
            </Field>
            <Field label="Your phone number *">
              <input className={inputClass} value={form.phoneNumber} onChange={set("phoneNumber", digits)} inputMode="numeric" />
            </Field>
            <Field label="Parent's phone number *">
              <input className={inputClass} value={form.parentPhoneNumber} onChange={set("parentPhoneNumber", digits)} inputMode="numeric" />
            </Field>
            <Field label="Email *">
              <input type="email" className={inputClass} value={form.email} onChange={set("email")} maxLength={150} />
            </Field>
            <Field label="Address">
              <input className={inputClass} value={form.address} onChange={set("address")} maxLength={300} />
            </Field>
            <Button type="submit" className="mt-2 cursor-pointer" disabled={busy}>
              {busy ? "Submitting..." : "Submit"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};

export default JoinPage;
