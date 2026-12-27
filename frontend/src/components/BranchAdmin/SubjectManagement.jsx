import React, { useEffect, useState } from "react";
import ActionButton from "../superAdmin/ActionButton";
import axios from "axios";
import { mainRoute } from "../apiroute";
import SubjectModel from "./Modal/SubjectModel";

import EditSubjectModal from "../subjects/EditSubjectModal";
import SubjectTable from "../subjects/SubjectTable";

const SubjectManagement = () => {
  const [editing, setEditing] = useState(null);
  const [open, setOpen] = useState(false);
  const [subjectData, setSubjectData] = useState([]);
  const [type, setType] = useState(false);
  const [subjec, setSubject] = useState({});

  const fetchSubject = async () => {
    let tok = JSON.parse(localStorage.getItem("user"));
    let token = tok.data.token;
    const { data } = await axios.get(`${mainRoute}/api/subject`, {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
    });
    const filterData = data.data.filter(
      (dat) => dat.batch.course.branchId === tok.data.user.branchId,
    );
    setSubjectData(filterData);
  };
  useEffect(() => {
    fetchSubject();
  }, []);
  return (
    <>
      {/* <div className="h-full w-full p-4 py-6 flex flex-wrap gap-5 flex-col items-center "> */}
      <div className="h-[91%] bg-white m-2 rounded-xl border border-stone-200 shadow-sm flex flex-col overflow-hidden gap-4 p-4">
        <SubjectTable
          subjects={subjectData}
          onAdd={() => {
            setOpen(true);
            setType("create");
          }}
          actions={(sub) => (
            <ActionButton user={sub} edit={false} onEdit={setEditing} setOp={setOpen} setUs={setSubject} setType={setType} />
          )}
        />
      </div>

      {editing && <EditSubjectModal subject={editing} onClose={() => setEditing(null)} onSaved={fetchSubject} />}
      <SubjectModel
        subject={subjec}
        open={open}
        setOpen={setOpen}
        type={type}
        refetch={fetchSubject}
      />
    </>
  );
};

export default SubjectManagement;
