"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";

// Everything about students in one place, for super admin and branch admin.
const tabs = [
  { name: "All Students", path: "/students" },
  { name: "New Registrations", path: "/students/registrations" },
  { name: "Attendance", path: "/students/attendance" },
  { name: "Attendance Report", path: "/students/attendance-report" },
  { name: "Weekly Tests", path: "/weekly-tests" },
  { name: "Fees", path: "/fees" },
];

// root: "/superadmin" or "/branchadmin". children: the screen of the chosen tab.
const StudentSection = ({ root, children }) => {
  const pathname = usePathname();
  return (
    <>
      <nav className="mx-2 mt-2 flex shrink-0 gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <Link
            key={t.path}
            href={`${root}${t.path}`}
            className={`whitespace-nowrap rounded-full border px-4 py-1.5 text-sm ${
              pathname === `${root}${t.path}`
                ? "border-maroon-700 bg-maroon-50 font-medium text-maroon-800"
                : "border-stone-300 bg-white text-slate-700 hover:border-maroon-300"
            }`}
          >
            {t.name}
          </Link>
        ))}
      </nav>
      <div className="min-h-0 flex-1 [&>*:first-child]:!h-[calc(100%-1rem)]">{children}</div>
    </>
  );
};

export default StudentSection;
