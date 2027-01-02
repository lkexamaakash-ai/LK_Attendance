"use client";
import React, { useState } from "react";
import BranchNavbar from "@/components/BranchAdmin/BranchNavbar";
import Header from "@/components/superAdmin/Header";
import Schedule from "@/components/schedule/Schedule";

const Page = () => {
  const [open, setOpen] = useState(false);
  return (
    <div className="h-screen w-full overflow-hidden bg-app xl:flex items-center">
      <BranchNavbar open={open} setOpen={setOpen} />
      <div className="h-full xl:w-[85%] overflow-hidden">
        <Header setOpen={setOpen} title="Schedule" />
        <Schedule />
      </div>
    </div>
  );
};

export default Page;
