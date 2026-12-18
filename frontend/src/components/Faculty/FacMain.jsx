"use client";
import { CalendarX2, CircleCheck, CircleX, Hourglass, Wallet } from "lucide-react";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import EmptyState from "../layout/EmptyState";
import StatCard from "../layout/StatCard";
import { api, errorText, getAuth } from "../students/shared";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // YYYY-MM-DD

const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true }) : "";

const dayOf = (iso) => (iso ? String(iso).slice(0, 10) : "");

const STATUS = {
  CONDUCTED: { text: "Conducted", cls: "bg-green-100 text-green-700" },
  CANCELLED: { text: "Cancelled", cls: "bg-red-100 text-red-700" },
  MISSED: { text: "Pre-cancelled", cls: "bg-amber-100 text-amber-700" },
  PENDING: { text: "Not marked yet", cls: "bg-stone-100 text-slate-600" },
};

// Faculty dashboard: the lectures of today and this month's numbers.
const FacMain = () => {
  const [faculty, setFaculty] = useState(null);
  const [lectures, setLectures] = useState([]);
  const [month, setMonth] = useState(null); // monthly summary (lecture-based faculty only)
  const [loading, setLoading] = useState(true);

  const now = new Date();

  useEffect(() => {
    const { user } = getAuth();
    if (!user?.id) return;
    const load = async () => {
      try {
        const { data } = await api("get", "users/role/dash", null, { userId: user.id, branchId: user.branch?.id });
        setFaculty(data.data.faculty);
        setLectures(data.data.lectures || []);
        if ((data.data.faculty?.facultyType || user.type) === "LECTURE_BASED") {
          const res = await api("get", `attendance/faculty/${user.id}/monthly-summary`, null, {
            month: now.getMonth() + 1,
            year: now.getFullYear(),
          });
          setMonth(res.data.data);
        }
      } catch (err) {
        toast.error(errorText(err, "Could not load the dashboard"));
      } finally {
        setLoading(false);
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const today = todayIST();
  const todays = lectures
    .filter((l) => dayOf(l.StartDate) <= today && (!l.completedAt || dayOf(l.completedAt) >= today))
    .map((l) => {
      const att = (l.attendance || []).find(
        (a) => new Date(a.date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) === today,
      );
      return { ...l, status: att ? att.status : "PENDING" };
    })
    .sort((a, b) => {
      const mins = (iso) => {
        const d = new Date(iso);
        return d.getHours() * 60 + d.getMinutes();
      };
      return mins(a.startTime) - mins(b.startTime);
    });

  const lectureBased = (faculty?.facultyType || getAuth().user?.type) === "LECTURE_BASED";
  const label = `${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
  const sub = <span className="block text-xs font-normal text-slate-500">{label}</span>;

  return (
    <div className="m-2 h-[91%] overflow-y-auto rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="mb-4 text-2xl font-semibold text-maroon-800">Welcome{faculty?.name ? `, ${faculty.name}` : ""} 👋</h2>

      {lectureBased && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Conducted" icon={CircleCheck} tone="green">
            {month ? month.conducted : "-"}
            {sub}
          </StatCard>
          <StatCard label="Remaining" icon={Hourglass} tone="gold">
            {month ? Math.max(month.remainingLectures, 0) : "-"}
            {sub}
          </StatCard>
          <StatCard label="Cancelled" icon={CircleX} tone="red">
            {month ? month.cancelled : "-"}
            {sub}
          </StatCard>
          <StatCard label="Pre-cancelled" icon={CalendarX2} tone="slate">
            {month ? month.missed : "-"}
            {sub}
          </StatCard>
          <StatCard label="Earned this month" icon={Wallet} tone="green">
            ₹{month ? month.totalPayout : "-"}
            <span className="block text-xs font-normal text-slate-500">₹{faculty?.lectureRate ?? "-"} per lecture</span>
          </StatCard>
        </div>
      )}
      {!lectureBased && faculty && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Salary" icon={Wallet} tone="green">
            ₹{faculty.salary}
            <span className="block text-xs font-normal text-slate-500">Per month</span>
          </StatCard>
        </div>
      )}

      <div className="mb-3 mt-6 flex flex-wrap items-baseline gap-2">
        <h3 className="text-sm font-semibold text-slate-800">Lectures today</h3>
        <span className="text-xs text-slate-500">
          {new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
        </span>
      </div>
      {loading ? (
        <p className="text-sm text-slate-500">Loading...</p>
      ) : todays.length === 0 ? (
        <EmptyState message="No lecture is scheduled for you today" />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-maroon-50 text-maroon-800">
              <tr>
                {["Time", "Subject", "Batch", "Branch", "Status"].map((h) => (
                  <th key={h} className="px-4 py-2.5 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {todays.map((l) => {
                const st = STATUS[l.status] || STATUS.PENDING;
                return (
                  <tr key={l.id} className="border-t border-stone-100">
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {formatTime(l.startTime)} - {formatTime(l.endTime)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{l.subject?.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {l.batch?.name}
                      <span className="block text-xs text-slate-500">{l.batch?.course?.name}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{l.batch?.course?.branch?.name}</td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${st.cls}`}>{st.text}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default FacMain;
