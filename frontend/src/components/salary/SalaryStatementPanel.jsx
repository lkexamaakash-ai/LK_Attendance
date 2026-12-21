"use client";
import { Button } from "@/components/ui/button";
import { Download } from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errorText, getAuth } from "../students/shared";
import { MONTHS, downloadStatementPdf, loadStatement } from "./statement";

const selectClass = "h-10 rounded-md border border-stone-300 bg-white px-3 text-sm outline-none focus:border-gold-500";
const toneClass = { plus: "text-green-700", minus: "text-red-700", info: "text-slate-800" };

// A faculty member's own salary statement: choose the month, see the breakup, download it as a PDF.
const SalaryStatementPanel = () => {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [faculty, setFaculty] = useState(null);
  const [statement, setStatement] = useState(null); // { key, data }
  const years = Array.from({ length: now.getFullYear() - 2024 + 1 }, (_, i) => 2024 + i);
  const key = `${month}|${year}`;

  useEffect(() => {
    const { user } = getAuth();
    if (!user?.id) return;
    api("get", "users/role/dash", null, { userId: user.id, branchId: user.branch?.id })
      .then(({ data }) => setFaculty(data.data.faculty))
      .catch((err) => toast.error(errorText(err, "Could not load your details")));
  }, []);

  useEffect(() => {
    const { user } = getAuth();
    if (!faculty || !user?.id) return;
    loadStatement({
      kind: "faculty",
      userId: user.id,
      facultyType: faculty.facultyType,
      lectureRate: faculty.lectureRate,
      month,
      year,
    })
      .then((data) => setStatement({ key, data }))
      .catch((err) => {
        setStatement({ key, data: null });
        toast.error(errorText(err, "Could not load the statement"));
      });
  }, [faculty, month, year, key]);

  const current = statement && statement.key === key ? statement.data : null;
  const loading = !statement || statement.key !== key;

  const download = async () => {
    const { user } = getAuth();
    try {
      await downloadStatementPdf(current, {
        name: faculty?.name || user?.name,
        role: "Faculty",
        phone: faculty?.phoneNumber || user?.phoneNumber,
        branch: user?.branch?.name,
      });
    } catch {
      toast.error("Could not make the PDF");
    }
  };

  return (
    <div className="m-2 h-[91%] overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <select className={selectClass} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>
              {m}
            </option>
          ))}
        </select>
        <select className={selectClass} value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <Button className="ml-auto cursor-pointer" onClick={download} disabled={!current}>
          <Download className="size-4" /> Download PDF
        </Button>
      </div>

      <div className="mt-5 max-w-2xl">
        {loading ? (
          <p className="text-sm text-slate-500">Loading...</p>
        ) : !current ? (
          <p className="text-sm text-slate-500">No statement for this month.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-stone-200">
            <div className="bg-maroon-50 px-4 py-3 font-semibold text-maroon-800">Salary statement - {current.title}</div>
            {current.rows.map((r) => (
              <div key={r.label} className="flex items-center justify-between gap-4 border-t border-stone-100 px-4 py-3 text-sm">
                <span className="text-slate-700">{r.label}</span>
                <span className={`font-medium ${toneClass[r.tone]}`}>{r.value}</span>
              </div>
            ))}
            <div className="flex items-center justify-between gap-4 bg-maroon-700 px-4 py-3 text-white">
              <span className="font-semibold">{current.netLabel}</span>
              <span className="text-lg font-semibold">{current.net}</span>
            </div>
            {(current.notes || []).map((n) => (
              <p key={n} className="px-4 py-2 text-xs text-slate-500">
                {n}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default SalaryStatementPanel;
