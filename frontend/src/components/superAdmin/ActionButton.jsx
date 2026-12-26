"use client";
import React, { useState } from "react";
import { CheckCircle2, KeyRound, Link2, MoreVertical, Pencil, RotateCcw, TimerReset, Trash2, UserRoundCog } from "lucide-react";

const itemClass =
  "flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-maroon-50 hover:text-maroon-800";

const ActionButton = ({
  user,
  edit = true,
  setOp,
  setUs,
  setType,
  needed,
  need,
  setReset,
  changepass,
  setChangePass,
  onComplete,
  onReopen,
  onEdit,
  onChangeFaculty,
}) => {
  const [open, setOpen] = useState(false);
  const handleEdit = (user) => {
    // alert(user.id)
  };

  const handleDelete = (user) => {
    setOp(true);
    setType("delete");
    setOpen(false);
    setUs(user);
  };

  const handleChangePassword = () => {};

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        aria-label="Actions"
        className="cursor-pointer rounded-lg p-2 text-slate-500 transition-colors hover:bg-maroon-50 hover:text-maroon-700"
      >
        <MoreVertical size={16} />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-44 overflow-hidden rounded-lg border border-stone-200 bg-white py-1 text-left shadow-lg">
          {needed && (
            <button
              onClick={() => {
                setOpen(false);
                setUs(user);
                setType("assign");
                setOp(true);
              }}
              className={itemClass}
            >
              <Link2 size={15} /> Assign
            </button>
          )}

          {edit && (
            <button
              onClick={() => {
                setOpen(false);
                handleEdit(user);
                setUs(user);
                setType("edit");
                setOp(true);
                setReset(false);
              }}
              className={itemClass}
            >
              <Pencil size={15} /> Edit
            </button>
          )}

          {need && (
            <button
              onClick={() => {
                setOpen(false);
                handleEdit(user);
                setUs(user);
                setType("edit");
                setOp(true);
                setReset(true);
              }}
              className={itemClass}
            >
              <TimerReset size={15} /> Reset
            </button>
          )}

          {onChangeFaculty && !user.completedAt && (
            <button
              onClick={() => {
                setOpen(false);
                onChangeFaculty(user);
              }}
              className={itemClass}
            >
              <UserRoundCog size={15} /> Change Faculty
            </button>
          )}

          {onComplete && !user.completedAt && (
            <button
              onClick={() => {
                setOpen(false);
                onComplete(user);
              }}
              className={itemClass}
            >
              <CheckCircle2 size={15} /> Complete
            </button>
          )}
          {onEdit && (
            <button
              onClick={() => {
                setOpen(false);
                onEdit(user);
              }}
              className={itemClass}
            >
              <Pencil size={15} /> Edit
            </button>
          )}

          {onReopen && user.completedAt && (
            <button
              onClick={() => {
                setOpen(false);
                onReopen(user);
              }}
              className={itemClass}
            >
              <RotateCcw size={15} /> Reopen
            </button>
          )}

          {changepass && (
            <button
              onClick={() => {
                setOpen(false);
                setUs(user);
                setChangePass(true);
              }}
              className={itemClass}
            >
              <KeyRound size={15} /> Change Password
            </button>
          )}

          <button
            onClick={() => {
              setOpen(false);
              handleDelete(user);
            }}
            className="flex w-full items-center gap-2 border-t border-stone-100 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
          >
            <Trash2 size={15} /> Delete
          </button>
        </div>
      )}
    </div>
  );
};

export default ActionButton;
