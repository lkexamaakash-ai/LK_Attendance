"use client"
import WeeklyTestReport from "@/components/weeklyTests/WeeklyTestReport"
import AppHeader from "@/components/layout/AppHeader"
import Navbar from "@/components/superAdmin/Navbar"
import React, { useState } from "react"

const Page = () => {
  const [open, setOpen] = useState(false)
  return (
    <div className="h-screen w-full overflow-hidden bg-app xl:flex items-center">
      <Navbar open={open} setOpen={setOpen} />
      <div className="h-full xl:w-[85%] overflow-hidden">
        <AppHeader setOpen={setOpen} title="Weekly Test Report" />
        <WeeklyTestReport role="SUPER_ADMIN" backPath="/superadmin/weekly-tests" />
      </div>
    </div>
  )
}

export default Page
