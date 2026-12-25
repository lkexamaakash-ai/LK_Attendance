"use client"
import StudentList from "@/components/students/StudentList"
import StudentSection from "@/components/students/StudentSection"
import AppHeader from "@/components/layout/AppHeader"
import React, { useState } from "react"
import BranchNavbar from "@/components/BranchAdmin/BranchNavbar"

const Page = () => {
  const [open, setOpen] = useState(false)
  return (
    <div className="h-screen w-full overflow-hidden bg-app xl:flex items-center">
      <BranchNavbar open={open} setOpen={setOpen} />
      <div className="flex h-full flex-col xl:w-[85%] overflow-hidden">
        <AppHeader setOpen={setOpen} title="Students" />
        <StudentSection root="/branchadmin">
          <StudentList role="BRANCH_ADMIN" basePath="/branchadmin/students" />
        </StudentSection>
      </div>
    </div>
  )
}

export default Page
