"use client";
import { Users, LayoutDashboard, GraduationCap, Briefcase, Library, BookOpen, Layers, Presentation, CalendarCheck, CalendarDays, ChartColumn, CircleUser, ClipboardList, IndianRupee } from "lucide-react";
import AppSidebar from "../layout/AppSidebar";

const items = [
  { name: "Dashboard", link: "/branchadmin", icon: LayoutDashboard },
  { name: "Faculty", link: "/branchadmin/faculty", icon: GraduationCap },
  { name: "Staff", link: "/branchadmin/staff", icon: Briefcase },
  { name: "Students", link: "/branchadmin/students", also: ["/branchadmin/weekly-tests", "/branchadmin/fees"], icon: Users },
  { name: "Classes", link: "/branchadmin/classsetup", icon: Presentation },
  { name: "Schedule", link: "/branchadmin/schedule", icon: CalendarDays },
  { name: "Attendance", link: "/branchadmin/attendance", icon: CalendarCheck },
  { name: "Report", link: "/branchadmin/report", icon: ChartColumn },
  { name: "Profile", link: "/branchadmin/profile", icon: CircleUser },
];

const BranchNavbar = ({ open, setOpen }) => (
  <AppSidebar items={items} open={open} setOpen={setOpen} roleLabel="Branch Admin" />
);

export default BranchNavbar;
