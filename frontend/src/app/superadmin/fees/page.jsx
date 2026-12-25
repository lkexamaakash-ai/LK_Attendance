"use client"
import FeeList from "@/components/fees/FeeList"
import StudentSection from "@/components/students/StudentSection"
import AppHeader from "@/components/layout/AppHeader"
import Navbar from "@/components/superAdmin/Navbar"
import React, { useState } from "react"

const Page = () => {
  const [open, setOpen] = useState(false)
  return (
    <div className="h-screen w-full overflow-hidden bg-app xl:flex items-center">
      <Navbar open={open} setOpen={setOpen} />
      <div className="flex h-full flex-col xl:w-[85%] overflow-hidden">
        <AppHeader setOpen={setOpen} title="Students" />
        <StudentSection root="/superadmin">
          <FeeList role="SUPER_ADMIN" />
        </StudentSection>
      </div>
    </div>
  )
}

export default Page
