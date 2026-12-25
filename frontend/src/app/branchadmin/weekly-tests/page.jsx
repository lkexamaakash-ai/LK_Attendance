"use client"
import WeeklyTestList from "@/components/weeklyTests/WeeklyTestList"
import StudentSection from "@/components/students/StudentSection"
import AppHeader from "@/components/layout/AppHeader"
import BranchNavbar from "@/components/BranchAdmin/BranchNavbar"
import React, { useState } from "react"

const Page = () => {
  const [open, setOpen] = useState(false)
  return (
    <div className="h-screen w-full overflow-hidden bg-app xl:flex items-center">
      <BranchNavbar open={open} setOpen={setOpen} />
      <div className="flex h-full flex-col xl:w-[85%] overflow-hidden">
        <AppHeader setOpen={setOpen} title="Students" />
        <StudentSection root="/branchadmin">
          <WeeklyTestList role="BRANCH_ADMIN" basePath="/branchadmin/weekly-tests" />
        </StudentSection>
      </div>
    </div>
  )
}

export default Page
