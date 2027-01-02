'use client'
import React, { useState } from 'react'
import StaffModal from './Models/StaffModal'
import AttendanceHub from '../layout/AttendanceHub'
import SlotAttendance from '../schedule/SlotAttendance'
import StudentAttendanceMarker from '../students/StudentAttendanceMarker'

const Attendance = () => {
  const [staOpen, setStaOpen] = useState(false)
  const [showSlots, setShowSlots] = useState(false)
  const [showStudents, setShowStudents] = useState(false)

  if (showSlots) {
    return <SlotAttendance onBack={() => setShowSlots(false)} />
  }

  if (showStudents) {
    return <StudentAttendanceMarker role="SUPER_ADMIN" onBack={() => setShowStudents(false)} />
  }

  return (
    <>
      <AttendanceHub
        onStaff={() => setStaOpen(true)}
        onFaculty={() => setShowSlots(true)}
        onStudent={() => setShowStudents(true)}
      />

      <StaffModal open={staOpen} setOpen={setStaOpen} />
    </>
  )
}

export default Attendance
