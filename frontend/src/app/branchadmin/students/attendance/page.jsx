"use client";
import React, { useState } from "react";
import BranchNavbar from "@/components/BranchAdmin/BranchNavbar";
import AppHeader from "@/components/layout/AppHeader";
import StudentAttendanceMarker from "@/components/students/StudentAttendanceMarker";
import StudentSection from "@/components/students/StudentSection";

const Page = () => {
  const [open, setOpen] = useState(false);
  return (
    <div className="h-screen w-full overflow-hidden bg-app xl:flex items-center">
      <BranchNavbar open={open} setOpen={setOpen} />
      <div className="flex h-full flex-col overflow-hidden xl:w-[85%]">
        <AppHeader setOpen={setOpen} title="Students" />
        <StudentSection root="/branchadmin">
          <StudentAttendanceMarker role="BRANCH_ADMIN" />
        </StudentSection>
      </div>
    </div>
  );
};

export default Page;
