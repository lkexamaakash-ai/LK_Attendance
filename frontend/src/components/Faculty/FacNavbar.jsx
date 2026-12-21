"use client";
import { LayoutDashboard, CalendarCheck, ClipboardCheck, ChartColumn, BookMarked, CircleUser, Wallet } from "lucide-react";
import AppSidebar from "../layout/AppSidebar";

const items = [
  { name: "Dashboard", link: "/faculty", icon: LayoutDashboard },
  { name: "Attendance", link: "/faculty/attendance", icon: CalendarCheck },
  { name: "Student Attendance", link: "/faculty/student-attendance", icon: ClipboardCheck },
  { name: "Report", link: "/faculty/report", icon: ChartColumn },
  { name: "My Subject & Batches", link: "/faculty/lecture", icon: BookMarked },
  { name: "Salary", link: "/faculty/salary", icon: Wallet },
  { name: "Profile", link: "/faculty/profile", icon: CircleUser },
];

const FacNavbar = ({ open, setOpen }) => (
  <AppSidebar items={items} open={open} setOpen={setOpen} roleLabel="Faculty" />
);

export default FacNavbar;
