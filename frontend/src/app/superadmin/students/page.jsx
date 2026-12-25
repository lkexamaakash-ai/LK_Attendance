"use client"
import StudentList from "@/components/students/StudentList"
import StudentSection from "@/components/students/StudentSection"
import AppHeader from "@/components/layout/AppHeader"
import React, { useState } from "react"
import Navbar from "@/components/superAdmin/Navbar"

const Page = () => {
  const [open, setOpen] = useState(false)
  return (
    <div className="h-screen w-full overflow-hidden bg-app xl:flex items-center">
      <Navbar open={open} setOpen={setOpen} />
      <div className="flex h-full flex-col xl:w-[85%] overflow-hidden">
        <AppHeader setOpen={setOpen} title="Students" />
        <StudentSection root="/superadmin">
          <StudentList role="SUPER_ADMIN" basePath="/superadmin/students" />
        </StudentSection>
      </div>
    </div>
  )
}

export default Page
