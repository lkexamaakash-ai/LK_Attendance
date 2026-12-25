"use client";
import { Button } from "@/components/ui/button";
import { Pencil, Plus, Trash2 } from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, ModalShell, api, dateInput, errorText, formatDate, inputClass } from "../students/shared";
import { STATUS, rupees, splitInstallments, todayDateInput } from "./feeUtils";

const MODES = ["CASH", "UPI", "BANK", "CHEQUE", "OTHER"];

// One student's fee of one course: the plan (total and installments), the payments, and adding a payment.
const FeeDetailModal = ({ enrollmentId, canEdit, onClose, onChanged }) => {
  const [d, setD] = useState(null);
  const [mode, setMode] = useState(null); // "plan" while the plan is being edited
  const [busy, setBusy] = useState(false);

  // payment form
  const [pay, setPay] = useState({ amount: "", paidOn: todayDateInput(), mode: "CASH", note: "" });
  // plan form
  const [total, setTotal] = useState("");
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState("3");
  const [first, setFirst] = useState(todayDateInput());

  const apply = (data) => {
    setD(data);
    if (canEdit && data.status === "NOT_SET") setMode("plan");
  };

  useEffect(() => {
    api("get", `fees/enrollment/${enrollmentId}`)
      .then(({ data }) => apply(data.data))
      .catch((err) => {
        toast.error(errorText(err, "Could not load the fee"));
        onClose();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enrollmentId]);

  const startPlanEdit = () => {
    setTotal(d.totalFee ? String(d.totalFee) : "");
    setRows(d.installments.length ? d.installments.map((i) => ({ amount: String(i.amount), dueDate: dateInput(i.dueDate) })) : []);
    setMode("plan");
  };

  // with a single installment, its amount follows the total
  const changeTotal = (value) => {
    setTotal(value);
    setRows((p) => (p.length === 1 ? [{ ...p[0], amount: value }] : p));
  };

  const run = async (fn, okText) => {
    try {
      setBusy(true);
      const { data } = await fn();
      setD(data.data);
      onChanged?.();
      if (okText) toast.success(okText);
      return true;
    } catch (err) {
      toast.error(errorText(err, "Something went wrong"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const savePlan = async () => {
    if (!(Number(total) > 0)) return toast.error("Enter the total fee");
    if (rows.length === 0) return toast.error("Add at least one installment");
    const ok = await run(
      () =>
        api("put", `fees/enrollment/${enrollmentId}/plan`, {
          totalFee: Number(total),
          installments: rows.map((r) => ({ amount: Number(r.amount), dueDate: r.dueDate })),
        }),
      "Fee plan saved",
    );
    if (ok) setMode(null);
  };

  const addPayment = async () => {
    if (!(Number(pay.amount) > 0)) return toast.error("Enter the amount received");
    const ok = await run(
      () => api("post", `fees/enrollment/${enrollmentId}/payments`, { ...pay, amount: Number(pay.amount) }),
      "Payment saved",
    );
    if (ok) setPay({ amount: "", paidOn: todayDateInput(), mode: "CASH", note: "" });
  };

  const removePayment = async (p) => {
    if (!window.confirm(`Remove the payment of ${rupees(p.amount)} on ${formatDate(p.paidOn)}?`)) return;
    await run(() => api("delete", `fees/payments/${p.id}`), "Payment removed");
  };

  const removeFee = async () => {
    if (!window.confirm(`Delete the fee of ${d.student.name} (${d.course.name})? All installments and ${d.payments.length} payment(s) will be removed. This cannot be undone.`)) return;
    const ok = await run(() => api("delete", `fees/enrollment/${enrollmentId}/plan`), "Fee deleted");
    if (ok) onClose();
  };

  const sum = rows.reduce((a, r) => a + (Number(r.amount) || 0), 0);
  const st = d ? STATUS[d.status] : null;

  return (
    <ModalShell wide title="Fee" subtitle={d ? `${d.student.name} · ${d.course.name} · ${d.branch.name}` : ""} onClose={onClose}>
      <div className="space-y-5 overflow-y-auto px-6 py-5 text-sm text-slate-700">
        {!d ? (
          <p className="text-slate-500">Loading...</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {[
                ["Total", rupees(d.totalFee)],
                ["Paid", rupees(d.paid)],
                ["Pending", rupees(d.pending)],
                ["Overdue", rupees(d.overdue)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-1.5">
                  <p className="text-xs text-slate-500">{k}</p>
                  <p className="font-semibold text-maroon-800">{v}</p>
                </div>
              ))}
              <div className="ml-auto flex items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${st.cls}`}>{st.text}</span>
                {canEdit && mode !== "plan" && (
                  <Button type="button" variant="outline" className="cursor-pointer" onClick={startPlanEdit}>
                    <Pencil className="size-3.5" /> Edit fee
                  </Button>
                )}
              </div>
            </div>

            {mode === "plan" ? (
              <div className="rounded-xl border border-maroon-100 p-4">
                <h4 className="mb-3 font-semibold text-slate-900">{d.status === "NOT_SET" ? "Set the fee" : "Edit fee"}</h4>
                <div className="flex flex-wrap items-end gap-3">
                  <Field label="Total fee (₹)" className="min-w-48 flex-1">
                    <input className={inputClass} value={total} onChange={(e) => changeTotal(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" />
                  </Field>
                  <div className="flex flex-wrap items-end gap-2">
                    <Field label="Installments">
                      <input className={`${inputClass} w-20`} value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))} inputMode="numeric" />
                    </Field>
                    <Field label="First due date">
                      <input type="date" className={inputClass} value={first} onChange={(e) => setFirst(e.target.value)} />
                    </Field>
                    <Button
                      type="button"
                      variant="outline"
                      className="cursor-pointer"
                      onClick={() => {
                        if (!(Number(total) > 0)) return toast.error("Enter the total fee first");
                        setRows(splitInstallments(total, count, first));
                      }}
                    >
                      Split
                    </Button>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  {rows.map((r, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-6 text-xs text-slate-400">{i + 1}.</span>
                      <input
                        className={`${inputClass} w-32`}
                        value={r.amount}
                        onChange={(e) => setRows((p) => p.map((x, n) => (n === i ? { ...x, amount: e.target.value.replace(/[^\d.]/g, "") } : x)))}
                        inputMode="decimal"
                        placeholder="Amount"
                      />
                      <input
                        type="date"
                        className={inputClass}
                        value={r.dueDate}
                        onChange={(e) => setRows((p) => p.map((x, n) => (n === i ? { ...x, dueDate: e.target.value } : x)))}
                      />
                      <button type="button" title="Remove" onClick={() => setRows((p) => p.filter((_, n) => n !== i))} className="cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setRows((p) => [...p, { amount: "", dueDate: first }])}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-maroon-700 hover:underline"
                  >
                    <Plus className="size-3.5" /> Add installment
                  </button>
                </div>

                <p className={`mt-2 text-xs ${rows.length && Math.abs(sum - Number(total)) > 0.01 ? "text-red-600" : "text-slate-500"}`}>
                  Installments add up to {rupees(sum)}
                  {Number(total) ? ` of ${rupees(total)}` : ""}.
                </p>
                <div className="mt-3 flex gap-2">
                  {d.status !== "NOT_SET" && (
                    <Button type="button" variant="outline" className="cursor-pointer" onClick={() => setMode(null)} disabled={busy}>
                      Cancel
                    </Button>
                  )}
                  <Button type="button" className="cursor-pointer" onClick={savePlan} disabled={busy}>
                    {busy ? "Saving..." : "Save fee plan"}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div>
                  <h4 className="mb-2 font-semibold text-slate-900">Installments</h4>
                  <div className="overflow-hidden rounded-xl border border-stone-200">
                    {d.installments.map((i) => (
                      <div key={i.id} className="flex items-center justify-between border-b border-stone-100 px-3 py-2 last:border-b-0">
                        <span>
                          {formatDate(i.dueDate)}
                          {i.overdue && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Overdue</span>}
                        </span>
                        <span className="text-right">
                          {rupees(i.amount)}
                          <span className={`ml-2 text-xs ${i.unpaid <= 0.01 ? "text-green-600" : "text-slate-500"}`}>
                            {i.unpaid <= 0.01 ? "paid" : `${rupees(i.unpaid)} left`}
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {canEdit && d.pending > 0 && (
                  <div className="rounded-xl border border-stone-200 p-4">
                    <h4 className="mb-3 font-semibold text-slate-900">Add a payment</h4>
                    <div className="grid gap-3 sm:grid-cols-4">
                      <Field label="Amount (₹)">
                        <input className={inputClass} value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value.replace(/[^\d.]/g, "") }))} inputMode="decimal" placeholder={String(d.pending)} />
                      </Field>
                      <Field label="Date">
                        <input type="date" className={inputClass} value={pay.paidOn} max={todayDateInput()} onChange={(e) => setPay((p) => ({ ...p, paidOn: e.target.value }))} />
                      </Field>
                      <Field label="Mode">
                        <select className={inputClass} value={pay.mode} onChange={(e) => setPay((p) => ({ ...p, mode: e.target.value }))}>
                          {MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Note (optional)">
                        <input className={inputClass} value={pay.note} maxLength={200} onChange={(e) => setPay((p) => ({ ...p, note: e.target.value }))} />
                      </Field>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <Button type="button" className="cursor-pointer" onClick={addPayment} disabled={busy}>
                        {busy ? "Saving..." : "Save payment"}
                      </Button>
                      <Button type="button" variant="outline" className="cursor-pointer" onClick={() => setPay((p) => ({ ...p, amount: String(d.pending) }))}>
                        Full pending amount
                      </Button>
                    </div>
                  </div>
                )}

                <div>
                  <h4 className="mb-2 font-semibold text-slate-900">Payments received</h4>
                  {d.payments.length === 0 ? (
                    <p className="text-slate-500">No payment yet.</p>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-stone-200">
                      {d.payments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2 border-b border-stone-100 px-3 py-2 last:border-b-0">
                          <span>
                            <b className="text-slate-900">{rupees(p.amount)}</b>
                            <span className="ml-2 text-xs text-slate-500">
                              {formatDate(p.paidOn)} · {p.mode} · by {p.receivedBy}
                              {p.note ? ` · ${p.note}` : ""}
                            </span>
                          </span>
                          {canEdit && (
                            <button title="Remove" onClick={() => removePayment(p)} className="cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600">
                              <Trash2 className="size-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {canEdit && d.status !== "NOT_SET" && (
                  <Button type="button" variant="outline" className="cursor-pointer border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700" onClick={removeFee} disabled={busy}>
                    <Trash2 className="size-4" /> Delete fee
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </div>
      <div className="border-t border-stone-100 px-6 py-4">
        <Button type="button" variant="outline" className="w-full cursor-pointer" onClick={onClose}>
          Close
        </Button>
      </div>
    </ModalShell>
  );
};

export default FeeDetailModal;
