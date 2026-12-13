"use client";
import EmptyState from "@/components/layout/EmptyState";
import React, { useEffect, useState } from "react";
import { Button } from "../ui/button";
import Image from "next/image";
import ActionButton from "./ActionButton";
import LectureModal from "./Models/LectureModal";
import axios from "axios";
import { mainRoute } from "../apiroute";
import LectureCompletionModal from "../layout/LectureCompletionModal";
import ChangeFacultyModal from "../layout/ChangeFacultyModal";

const LectureManagement = () => {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("");
  const [reset, setReset] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [completion, setCompletion] = useState(null); // { lecture, mode }
  const [facultyChange, setFacultyChange] = useState(null); // lecture whose faculty is being changed

  const [lectureData, setLectureData] = useState([]);

  const [lec, setLectures] = useState({});

  const fetchLecture = async () => {
    let tok = JSON.parse(localStorage.getItem("user"));
    let token = tok.data.token;

    const { data } = await axios.get(`${mainRoute}/api/lecture`, {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });

    setLectureData(data.data);
  };

  useEffect(() => {
    fetchLecture();
  }, []);

  const lists = [
    "Start Date",
    "Status",
    "Subject",
    "Faculty",
    "Batch",
    "Course",
    "Branch",
    "Start Time",
    "End Time",
    "Actions",
  ];

  function formatTime(isoIst) {
    console.log(isoIst);
    if (!isoIst) return "";

    // 🔥 remove Z so JS treats it as local time
    const safeIso = isoIst;

    const date = new Date(safeIso);

    return date.toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  }

  const toAmPm = (isoIst) => {
    return new Date(isoIst).toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  return (
    <>
      {/* <div className="h-full w-full p-4 py-6 flex flex-wrap gap-5 flex-col items-center "> */}
      <div className="h-[91%] bg-white m-2 rounded-xl border border-stone-200 shadow-sm flex flex-col overflow-hidden gap-5 p-4 py-6 flex-wrap ">
        <div className="w-full flex items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
              className="size-4 accent-maroon-700"
            />
            Show completed lectures
          </label>
          <Button
            variant="secondary"
            className={`bg-maroon-700 text-white hover:bg-maroon-800 cursor-pointer `}
            onClick={() => {
              setOpen(true);
              setType("create");
            }}
          >
            Add New Lecture
          </Button>
        </div>
        <div className="w-full h-[91%] overflow-y-auto overflow-x-auto xl:overflow-x-hidden pb-10">
          <ul className="grid grid-cols-[60px_180px_260px_220px_140px_140px_120px_100px_100px]  xl:grid-cols-10 px-4 py-3   font-semibold rounded-lg border border-maroon-100 bg-maroon-50 text-maroon-800 text-center">
            {lists.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>

          {lectureData.filter((l) => showCompleted || !l.completedAt).length > 0 ? (
            lectureData
              .filter((l) => showCompleted || !l.completedAt)
              .map((lecture, index) => {
              return (
                <ul
                  key={index}
                  className="border-b border-stone-200 text-slate-700 transition-colors grid  grid-cols-[60px_180px_260px_220px_140px_140px_120px_100px_100px] xl:grid-cols-10 px-4 py-3   text-center items-center hover:bg-maroon-50/70"
                >
                  {/* <li className="font-semibold">{index + 1}</li> */}
                  <li>{lecture.StartDate.split("T")[0]}</li>
                  <li>
                    {lecture.completedAt ? (
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-slate-600">
                        Completed {lecture.completedAt.split("T")[0]}
                      </span>
                    ) : (
                      <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Running</span>
                    )}
                  </li>
                  <li>{lecture.subject.name}</li>
                  <li>{lecture.faculty.name}</li>
                  <li>{lecture.batch.name}</li>
                  <li>{lecture.batch.course.name}</li>
                  <li>{lecture.batch.course.branch.name}</li>
                  <li>{formatTime(lecture.startTime)}</li>
                  {/* <li>{lecture.endTime.split("T")[1].split(":00")[0]}</li> */}
                  <li>{formatTime(lecture.endTime)}</li>
                  <li className="flex justify-center">
                    <ActionButton
                      user={lecture}
                      // needed={true}
                      setOp={setOpen}
                      setUs={setLectures}
                      setType={setType}
                      need={true}
                      setReset={setReset}
                      onComplete={(l) => setCompletion({ lecture: l, mode: "complete" })}
                      onReopen={(l) => setCompletion({ lecture: l, mode: "reopen" })}
                      onChangeFaculty={(l) => setFacultyChange(l)}
                    />
                  </li>
                </ul>
              );
            })
          ) : (
            <EmptyState message="No Lecture" />
          )}
        </div>
      </div>
      {completion && (
        <LectureCompletionModal
          lecture={completion.lecture}
          mode={completion.mode}
          onClose={() => setCompletion(null)}
          onDone={() => {
            setCompletion(null);
            fetchLecture();
          }}
        />
      )}
      {facultyChange && (
        <ChangeFacultyModal
          lecture={facultyChange}
          onClose={() => setFacultyChange(null)}
          onDone={() => {
            setFacultyChange(null);
            fetchLecture();
          }}
        />
      )}
      <LectureModal
        refetch={fetchLecture}
        open={open}
        setOpen={setOpen}
        type={type}
        lec={lec}
        reset={reset}
      />
    </>
  );
};

export default LectureManagement;
