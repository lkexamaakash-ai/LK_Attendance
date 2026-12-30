"use client";
import { Users, LayoutDashboard, GraduationCap, Briefcase, Library, BookOpen, Layers, Presentation, CalendarCheck, ChartColumn, CircleUser, ClipboardList, IndianRupee } from "lucide-react";
import AppSidebar from "../layout/AppSidebar";

const items = [
  { name: "Dashboard", link: "/branchadmin", icon: LayoutDashboard },
  { name: "Classes", link: "/branchadmin/classsetup", icon: Presentation },
  { name: "Attendance", link: "/branchadmin/attendance", icon: CalendarCheck },
  { name: "Profile", link: "/branchadmin/profile", icon: CircleUser },
];

const BranchNavbar = ({ open, setOpen }) => (
  <AppSidebar items={items} open={open} setOpen={setOpen} roleLabel="Branch Admin" />
);

export default BranchNavbar;
