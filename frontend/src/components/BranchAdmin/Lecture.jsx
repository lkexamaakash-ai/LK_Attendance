"use client";
import React, { useEffect, useState } from "react";
import { Button } from "../ui/button";
import ActionBtn from "./ActionBtn";
import LectureCreateModal from "./Modal/LectureCreateModal";
import { useManagement } from "@/context/ManagementContext";
import LectureCompletionModal from "../layout/LectureCompletionModal";
import ChangeFacultyModal from "../layout/ChangeFacultyModal";

const Lecture = () => {
  const [createOpen, setCreateOpen] = useState(false);
  const [type, setType] = useState("");
  const [lecu, setLecture] = useState({});
  const [reset, setReset] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [completion, setCompletion] = useState(null); // { lecture, mode }
  const [facultyChange, setFacultyChange] = useState(null);

  const branchLectureHeaders = [
    "Start Date",
    "Status",
    "Subject",
    "Faculty",
    "In Time",
    "Out Time",
    "Created On",
    "Actions",
  ];

  const [branchLectureData, setBranchLectureData] = useState([]);

  const formatTime = (isoTime) => {
    if (!isoTime) return "";
    const date = new Date(isoTime);
    return date.toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  const { fetchLecture } = useManagement();

  const loaddata = async () => {
    const user = JSON.parse(localStorage.getItem("user"));
    const branchId = user.data.user.branchId;

    const userDate = await fetchLecture();
    console.log(userDate);
    const filterData = userDate.filter(
      (user) => user.batch.course.branchId === branchId,
    );
    console.log(filterData);
    setBranchLectureData(filterData);
  };
  useEffect(() => {
    loaddata();
  }, []);

  return (
    <>
      <div className="h-[91%] rounded-xl border border-stone-200 shadow-sm bg-white m-2  p-4 py-2 flex flex-wrap gap-5 flex-col items-center">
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
            className={`cursor-pointer bg-maroon-700 text-white hover:bg-maroon-800 `}
            onClick={() => {
              setCreateOpen(true);
              setType("create");
            }}
          >
            Create New Lecture
          </Button>
        </div>

        <div className="w-full h-[91%] overflow-auto">
          <ul className="grid grid-cols-[100px_250px_150px_150px_140px_140px_160px_140px] xl:grid-cols-8  px-4 py-3 xl:border border-maroon-100 bg-maroon-50 text-maroon-800 rounded-lg font-semibold text-center">
            {branchLectureHeaders.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>

          {branchLectureData
            .filter((lec) => showCompleted || !lec.completedAt)
            .map((lec, index) => (
            <ul
              key={index}
              className={`grid grid-cols-[100px_250px_150px_150px_140px_140px_160px_140px] xl:grid-cols-8 px-4 py-3 xl:border-b border-stone-200 text-center items-center text-wrap text-slate-700 transition-colors hover:bg-maroon-50/70`}
            >
              <li>{lec.StartDate.split("T")[0]}</li>
              <li>
                {lec.completedAt ? (
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-slate-600">
                    Completed {lec.completedAt.split("T")[0]}
                  </span>
                ) : (
                  <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">Running</span>
                )}
              </li>
              <li>{lec.subject.name}</li>
              <li>{lec.faculty.name}</li>
              <li>{formatTime(lec.startTime)}</li>
              <li>{formatTime(lec.endTime)}</li>
              <li>{lec.createdAt.split("T")[0]}</li>
              <li>
                <ActionBtn
                  setType={setType}
                  op={createOpen}
                  setOp={setCreateOpen}
                  type={type}
                  lecu={lec}
                  setlecture={setLecture}
                  need={true}
                  setReset={setReset}
                  onComplete={(l) => setCompletion({ lecture: l, mode: "complete" })}
                  onReopen={(l) => setCompletion({ lecture: l, mode: "reopen" })}
                  onChangeFaculty={(l) => setFacultyChange(l)}
                />
              </li>
            </ul>
          ))}
        </div>
      </div>
      {completion && (
        <LectureCompletionModal
          lecture={completion.lecture}
          mode={completion.mode}
          onClose={() => setCompletion(null)}
          onDone={() => {
            setCompletion(null);
            loaddata();
          }}
        />
      )}
      {facultyChange && (
        <ChangeFacultyModal
          lecture={facultyChange}
          onClose={() => setFacultyChange(null)}
          onDone={() => {
            setFacultyChange(null);
            loaddata();
          }}
        />
      )}
      <LectureCreateModal
        refetch={loaddata}
        lec={lecu}
        open={createOpen}
        setOpen={setCreateOpen}
        type={type}
        reset={reset}
      />
    </>
  );
};

export default Lecture;
