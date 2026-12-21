import { formatDate } from "../students/shared";

// 12000 -> ₹12,000 and 1234.5 -> ₹1,234.5
export const rupees = (n) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return `₹${v.toLocaleString("en-IN")}`;
};

export const STATUS = {
  OVERDUE: { text: "Overdue", cls: "bg-red-100 text-red-700" },
  PENDING: { text: "Pending", cls: "bg-amber-100 text-amber-700" },
  PAID: { text: "Paid", cls: "bg-green-100 text-green-700" },
  NOT_SET: { text: "Fee not set", cls: "bg-stone-100 text-slate-600" },
};

// The WhatsApp reminder for the student or for the parent.
export const reminderMessage = (row, to) => {
  const course = row.course.name;
  const late = row.overdue > 0 ? ` (${rupees(row.overdue)} of it was due earlier)` : "";
  const next = row.nextDue ? ` Next due date: ${formatDate(row.nextDue)}.` : "";
  return to === "parent"
    ? `Dear Parent, the fee of ${rupees(row.pending)} for ${row.student.name}'s course ${course} is pending${late}.${next} Please pay it at the earliest. Thank you.`
    : `Hello ${row.student.name}, this is a reminder that your fee of ${rupees(row.pending)} for ${course} is pending${late}.${next} Please pay it at the earliest. Thank you.`;
};

// today in India as YYYY-MM-DD
export const todayDateInput = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// Splits a total fee into equal installments, one every month from the first due date.
export const splitInstallments = (total, count, firstDate) => {
  const n = Math.max(1, Math.min(24, Number(count) || 1));
  const t = Number(total) || 0;
  const each = Math.floor((t / n) * 100) / 100;
  const start = new Date(`${firstDate}T00:00:00.000Z`);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(start.getUTCDate(), lastDay));
    const amount = i === n - 1 ? Math.round((t - each * (n - 1)) * 100) / 100 : each;
    return { amount: String(amount), dueDate: d.toISOString().slice(0, 10) };
  });
};
