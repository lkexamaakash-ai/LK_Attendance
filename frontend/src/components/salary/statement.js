import { api } from "../students/shared";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const rs = (n) => `Rs. ${Math.round(Number(n) || 0).toLocaleString("en-IN")}`;
const sign = (n) => (n < 0 ? "minus" : "plus");

// Builds the salary statement of one month from the numbers the server already calculates.
// Returns { title, rows: [{ label, value, tone }], netLabel, net }.  tone: "plus" | "minus" | "info"
export const loadStatement = async ({ kind, userId, facultyType, lectureRate, month, year }) => {
  const title = `${MONTHS[month - 1]} ${year}`;

  if (kind === "staff") {
    const { data } = await api("get", `staffAttendance/report/salary-summary/${userId}`, null, { month, year });
    const d = data.data;
    const b = d.breakdown;
    const rows = [
      { label: "Monthly salary", value: rs(d.monthlySalary), tone: "info" },
      { label: `Late penalty (${b.lateDays} late ${b.lateDays === 1 ? "day" : "days"})`, value: `- ${rs(b.fixedLatePenalties)}`, tone: "minus" },
      { label: "Penalty for short working hours", value: `- ${rs(b.totalExtaPenalties)}`, tone: "minus" },
      { label: "Overtime pay", value: `+ ${rs(b.totalOvertimePay)}`, tone: "plus" },
      {
        label: `Leave adjustment (${b.leaveDays} leave ${b.leaveDays === 1 ? "day" : "days"}, ${b.paidLeavesUsed} paid)`,
        value: `${b.extraPay < 0 ? "-" : "+"} ${rs(Math.abs(b.extraPay))}`,
        tone: sign(b.extraPay),
      },
    ];
    return {
      title,
      rows,
      netLabel: "Net pay",
      net: rs(d.netPay),
      notes: [
        `Per day salary: ${rs(b.perDaySalary)} (${b.daysInMonth} days in the month).`,
        "Up to 4 leaves a month are paid. Amounts are rounded to the rupee.",
      ],
    };
  }

  if (facultyType === "SALARY_BASED") {
    const { data } = await api("get", `attendance/faculty/salary-summary/${userId}`, null, { month, year });
    const d = data.data;
    return {
      title,
      rows: [
        { label: "Monthly salary", value: rs(d.monthlySalary), tone: "info" },
        { label: `Leave deduction (${d.leaveDays} leave ${d.leaveDays === 1 ? "day" : "days"})`, value: `- ${rs(d.leaveDeduction)}`, tone: "minus" },
      ],
      netLabel: "Net salary",
      net: rs(d.netSalary),
      notes: [`Per day salary: ${rs(d.perDaySalary)} (${d.totalDays} days in the month). Working days: ${d.workingDays}.`],
    };
  }

  const { data } = await api("get", `attendance/faculty/${userId}/monthly-summary`, null, { month, year });
  const d = data.data;
  const pen = d.penalties || {};
  return {
    title,
    rows: [
      { label: "Rate per lecture", value: rs(lectureRate), tone: "info" },
      { label: "Lectures conducted", value: String(d.conducted), tone: "info" },
      { label: "Lectures cancelled", value: String(d.cancelled), tone: "info" },
      { label: "Lectures pre-cancelled", value: String(d.missed), tone: "info" },
      { label: "Late start", value: String((pen.late || 0) + (pen.both || 0)), tone: "info" },
      { label: "Early finish", value: String((pen.early || 0) + (pen.both || 0)), tone: "info" },
    ],
    netLabel: "Total payout",
    net: rs(d.totalPayout),
    notes: ["The payout is the total of the payouts of the conducted lectures of the month."],
  };
};

// Makes the PDF and downloads it. The PDF font has no rupee sign, so amounts are written as "Rs.".
export const downloadStatementPdf = async (statement, person) => {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const left = 48;
  const right = 547;
  let y = 56;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(122, 31, 61);
  doc.text("LK ACADEMY", left, y);
  y += 22;
  doc.setFontSize(13);
  doc.setTextColor(30, 30, 30);
  doc.text(`Salary Statement - ${statement.title}`, left, y);
  y += 10;
  doc.setDrawColor(122, 31, 61);
  doc.line(left, y, right, y);
  y += 24;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const details = [
    ["Name", person.name],
    ["Role", person.role],
    ["Phone", person.phone],
    ["Branch", person.branch],
  ].filter(([, v]) => v);
  details.forEach(([k, v]) => {
    doc.setTextColor(110, 110, 110);
    doc.text(k, left, y);
    doc.setTextColor(30, 30, 30);
    doc.text(String(v), left + 70, y);
    y += 18;
  });
  y += 10;

  doc.setFillColor(250, 240, 243);
  doc.rect(left, y - 14, right - left, 22, "F");
  doc.setFont("helvetica", "bold");
  doc.text("Details", left + 8, y);
  doc.text("Amount", right - 8, y, { align: "right" });
  y += 26;

  doc.setFont("helvetica", "normal");
  statement.rows.forEach((r) => {
    if (r.tone === "minus") doc.setTextColor(185, 28, 28);
    else if (r.tone === "plus") doc.setTextColor(21, 128, 61);
    else doc.setTextColor(30, 30, 30);
    doc.text(r.label, left + 8, y);
    doc.text(r.value, right - 8, y, { align: "right" });
    doc.setDrawColor(230, 230, 230);
    doc.line(left, y + 8, right, y + 8);
    y += 24;
  });

  doc.setFillColor(122, 31, 61);
  doc.rect(left, y - 6, right - left, 28, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(statement.netLabel, left + 8, y + 12);
  doc.text(statement.net, right - 8, y + 12, { align: "right" });
  y += 54;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(110, 110, 110);
  (statement.notes || []).forEach((n) => {
    doc.splitTextToSize(n, right - left).forEach((line) => {
      doc.text(line, left, y);
      y += 13;
    });
  });
  y += 8;
  doc.text(`Generated on ${new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}. This is a system generated statement.`, left, y);

  doc.save(`Salary-${String(person.name || "statement").replace(/\s+/g, "-")}-${statement.title.replace(/\s+/g, "-")}.pdf`);
};
