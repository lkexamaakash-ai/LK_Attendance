"use client";
import { Button } from "@/components/ui/button";
import { MessageCircle } from "lucide-react";
import React, { useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Field, ModalShell } from "../students/shared";

// Click-to-chat: opens WhatsApp (app or WhatsApp Web) with the number and a ready message.
// Nothing is sent by the server; the sender just presses Send in WhatsApp.

export const whatsappNumber = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`; // Indian mobile numbers are stored without country code
  return digits;
};

const TEMPLATES = {
  student: [
    { label: "Blank", text: (n) => `Hello ${n}, ` },
    { label: "Absent", text: (n) => `Hello ${n}, you were absent in today's class. Please let us know the reason and make sure to attend the next lecture.` },
    { label: "Fee reminder", text: (n) => `Hello ${n}, this is a gentle reminder regarding your pending fees. Please clear it at the earliest.` },
    { label: "Class update", text: (n) => `Hello ${n}, there is an update regarding your class: ` },
  ],
  faculty: [
    { label: "Blank", text: (n) => `Hello ${n}, ` },
    { label: "Lecture reminder", text: (n) => `Hello ${n}, a reminder about your upcoming lecture. Please be on time and mark your attendance.` },
    { label: "Schedule change", text: (n) => `Hello ${n}, there is a change in your lecture schedule: ` },
  ],
  staff: [
    { label: "Blank", text: (n) => `Hello ${n}, ` },
    { label: "Attendance", text: (n) => `Hello ${n}, please make sure you mark your attendance on time every day.` },
    { label: "Notice", text: (n) => `Hello ${n}, notice: ` },
  ],
};

// message: a ready message to start from (instead of the standard ones). onOpen: called when WhatsApp is opened.
// compact: a small pill with the label, for use inside table rows.
const WhatsAppButton = ({ phone, name, kind = "student", className = "", label, message: readyMessage, onOpen, compact }) => {
  const [open, setOpen] = useState(false);
  const templates = readyMessage
    ? [{ label: "Result message", text: () => readyMessage }]
    : TEMPLATES[kind] || TEMPLATES.student;
  const [message, setMessage] = useState("");

  const number = whatsappNumber(phone);
  if (!number) return null;

  const openChat = () => {
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(message.trim())}`, "_blank", "noopener,noreferrer");
    setOpen(false);
    onOpen?.();
  };

  return (
    <>
      <button
        type="button"
        title={`WhatsApp ${name || ""}`.trim()}
        aria-label={`WhatsApp ${name || ""}`.trim()}
        onClick={(e) => {
          e.stopPropagation();
          setMessage(templates[0].text(name || ""));
          setOpen(true);
        }}
        className={`inline-flex shrink-0 cursor-pointer items-center justify-center bg-green-50 text-green-600 transition-colors hover:bg-green-100 ${
          compact
            ? "h-7 gap-1 rounded-full border border-green-200 px-2 text-xs font-medium"
            : label
              ? "h-9 gap-1.5 rounded-lg border border-green-200 px-3 text-sm font-medium"
              : "size-7 rounded-full"
        } ${className}`}
      >
        <MessageCircle className={compact ? "size-3.5" : "size-4"} />
        {label}
      </button>

      {open &&
        createPortal(
        <div onClick={(e) => e.stopPropagation()}>
          <ModalShell title="WhatsApp message" subtitle={`${name || ""} · +${number}`} onClose={() => setOpen(false)}>
            <div className="space-y-4 overflow-y-auto px-6 py-5 text-sm text-slate-700">
              <div className="flex flex-wrap gap-2">
                {templates.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    onClick={() => setMessage(t.text(name || ""))}
                    className="cursor-pointer rounded-full border border-maroon-100 bg-maroon-50 px-3 py-1 text-xs font-medium text-maroon-800 hover:bg-maroon-100"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <Field label="Message">
                <textarea
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-maroon-400"
                />
              </Field>
              <p className="text-xs text-slate-500">WhatsApp will open with this message ready. Press Send there.</p>
            </div>
            <div className="flex gap-3 border-t border-stone-100 px-6 py-4">
              <Button type="button" variant="outline" className="flex-1 cursor-pointer" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                className="flex-1 cursor-pointer bg-green-600 hover:bg-green-700"
                onClick={() => (message.trim() ? openChat() : toast.error("Please write a message"))}
              >
                Open WhatsApp
              </Button>
            </div>
          </ModalShell>
        </div>,
        document.body,
      )}
    </>
  );
};

export default WhatsAppButton;
