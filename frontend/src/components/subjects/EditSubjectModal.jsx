"use client";
import { Button } from "@/components/ui/button";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Field, ModalShell, api, errorText, inputClass } from "../students/shared";

// Edit a subject's name and assigned faculty.
const EditSubjectModal = ({ subject, onClose, onSaved }) => {
  const oldFaculty = String(subject.facultySubjects?.[0]?.faculty?.id || "");
  const branchId = subject.batch?.course?.branch?.id;
  const [name, setName] = useState(subject.name);
  const [facultyId, setFacultyId] = useState(oldFaculty);
  const [faculty, setFaculty] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api("get", "users/allusers")
      .then(({ data }) =>
        setFaculty(
          data.data.filter(
            (u) =>
              String(u.id) === oldFaculty ||
              (u.role === "FACULTY" && u.isActive !== false && u.facultyBranches?.some((b) => b.branchId === branchId))
          )
        )
      )
      .catch((err) => toast.error(errorText(err, "Could not load the faculty list")));
  }, [branchId, oldFaculty]);

  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Please enter the subject name");
    try {
      setBusy(true);
      // faculty is sent only when it was changed
      await api("put", `subject/${subject.id}`, { name: name.trim(), ...(facultyId !== oldFaculty && { facultyId }) });
      toast.success("Subject updated");
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(errorText(err, "Could not update the subject"));
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title="Edit Subject"
      subtitle={`${subject.batch?.name} · ${subject.batch?.course?.name} · ${subject.batch?.course?.branch?.name}`}
      onClose={onClose}
    >
      <form onSubmit={save} className="flex flex-col gap-4 px-6 py-5">
        <Field label="Subject name">
          <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        </Field>
        <Field label="Assigned faculty">
          <select className={inputClass} value={facultyId} onChange={(e) => setFacultyId(e.target.value)}>
            <option value="">Not assigned</option>
            {faculty.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </Field>
        <p className="text-xs text-slate-500">Lectures already scheduled keep their faculty. Change those in Lecture Management.</p>
        <Button type="submit" className="cursor-pointer" disabled={busy}>
          {busy ? "Saving..." : "Save changes"}
        </Button>
      </form>
    </ModalShell>
  );
};

export default EditSubjectModal;
