"use client";
import { Button } from "@/components/ui/button";
import { Building2, Camera, Eye, EyeOff, KeyRound, Pencil, Trash2 } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api, errorText } from "../students/shared";
import PasskeyCard from "./PasskeyCard";

const roleNames = {
  SUPER_ADMIN: "Super Admin",
  BRANCH_ADMIN: "Branch Admin",
  FACULTY: "Faculty",
  STAFF: "Staff",
};

const initialsOf = (name = "") =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "U";

const dateInput = (v) => (v ? new Date(v).toISOString().slice(0, 10) : "");
const showDate = (v) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "Not set";
const timeOf = (iso) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "";

const inputCls =
  "h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-maroon-400 focus:ring-2 focus:ring-maroon-100";

// keep the stored login in step with the profile, so the top bar shows the new name and photo
const syncStoredUser = (p) => {
  try {
    const stored = JSON.parse(localStorage.getItem("user"));
    if (stored?.data?.user) {
      stored.data.user = { ...stored.data.user, name: p.name, phoneNumber: p.phoneNumber, photoUrl: p.photoUrl };
      localStorage.setItem("user", JSON.stringify(stored));
      window.dispatchEvent(new Event("user-updated"));
    }
  } catch {
    /* the profile still saved */
  }
};

// a square, 256 px JPEG: small enough to store with the profile
const resizePhoto = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const size = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      canvas
        .getContext("2d")
        .drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, 256, 256);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });

const Section = ({ title, subtitle, children, action }) => (
  <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const Row = ({ label, children, wide }) => (
  <div className={wide ? "sm:col-span-2" : ""}>
    <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
    {children}
  </div>
);

const Value = ({ children }) => <p className="min-h-6 text-sm text-slate-900">{children || <span className="text-slate-400">Not set</span>}</p>;

// One profile page for super admin, branch admin, faculty and staff.
const MyProfile = () => {
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef(null);

  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [passBusy, setPassBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api("get", "users/me");
      setProfile(data.data);
      syncStoredUser(data.data);
    } catch (err) {
      setLoadError(errorText(err, "Could not load your profile"));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = () => {
    setForm({
      name: profile.name || "",
      phoneNumber: profile.phoneNumber || "",
      email: profile.email || "",
      address: profile.address || "",
      dateOfBirth: dateInput(profile.dateOfBirth),
      joiningDate: dateInput(profile.joiningDate),
    });
    setEditing(true);
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async () => {
    if (!form.name.trim()) return toast.error("Please enter your name");
    if (!/^\d{10}$/.test(form.phoneNumber.trim())) return toast.error("Mobile number must be 10 digits");
    try {
      setSaving(true);
      const { data } = await api("patch", "users/me", { ...form, phoneNumber: form.phoneNumber.trim() });
      setProfile(data.data);
      syncStoredUser(data.data);
      setEditing(false);
      toast.success("Profile updated");
    } catch (err) {
      toast.error(errorText(err, "Could not save your profile"));
    } finally {
      setSaving(false);
    }
  };

  const changePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Please choose an image file");
    try {
      setPhotoBusy(true);
      const photoUrl = await resizePhoto(file);
      const { data } = await api("patch", "users/me", { photoUrl });
      setProfile(data.data);
      syncStoredUser(data.data);
      toast.success("Photo updated");
    } catch (err) {
      toast.error(errorText(err, "Could not update the photo"));
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    try {
      setPhotoBusy(true);
      const { data } = await api("patch", "users/me", { photoUrl: null });
      setProfile(data.data);
      syncStoredUser(data.data);
      toast.success("Photo removed");
    } catch (err) {
      toast.error(errorText(err, "Could not remove the photo"));
    } finally {
      setPhotoBusy(false);
    }
  };

  const changePassword = async () => {
    if (!oldPass || !newPass) return toast.error("Please enter your old and new password");
    if (newPass.length < 6) return toast.error("New password must be at least 6 characters");
    if (newPass !== confirmPass) return toast.error("The new passwords do not match");
    try {
      setPassBusy(true);
      const { data } = await api("put", `auth/changepass/${profile.id}`, { newPass, oldPass });
      if (data?.data?.data === "wrong pass") {
        toast.error("Your old password is not correct");
        return;
      }
      setOldPass("");
      setNewPass("");
      setConfirmPass("");
      toast.success("Password changed");
    } catch (err) {
      toast.error(errorText(err, "Could not change the password"));
    } finally {
      setPassBusy(false);
    }
  };

  if (loadError) return <p className="m-6 text-sm text-red-600">{loadError}</p>;
  if (!profile) return <p className="m-6 text-sm text-slate-500">Loading...</p>;

  const branches =
    profile.role === "FACULTY" && profile.facultyBranches?.length
      ? profile.facultyBranches.map((b) => b.branch?.name).filter(Boolean)
      : profile.branch?.name
        ? [profile.branch.name]
        : [];
  const subjects = [...new Set((profile.facultySubjects || []).map((fs) => fs.subject?.name).filter(Boolean))];

  return (
    <div className="m-2 h-[91%] space-y-4 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-3 sm:p-5">
      {/* who you are */}
      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="h-24 bg-gradient-to-r from-maroon-800 to-maroon-600 sm:h-28" />
        <div className="flex flex-wrap items-end justify-between gap-4 px-5 pb-5 sm:px-6">
          <div className="-mt-12 flex items-end gap-4 sm:-mt-14">
            <div className="relative">
              {profile.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={profile.photoUrl}
                  alt={profile.name}
                  className="size-24 rounded-full border-4 border-white object-cover shadow-md sm:size-28"
                />
              ) : (
                <div className="flex size-24 items-center justify-center rounded-full border-4 border-white bg-maroon-700 text-3xl font-semibold text-white shadow-md sm:size-28">
                  {initialsOf(profile.name)}
                </div>
              )}
              <button
                onClick={() => fileRef.current?.click()}
                disabled={photoBusy}
                aria-label="Change photo"
                className="absolute bottom-0 right-0 flex size-9 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-gold-500 text-white shadow hover:bg-gold-600 disabled:opacity-60"
              >
                <Camera className="size-4" />
              </button>
              <input ref={fileRef} type="file" accept="image/*" onChange={changePhoto} className="hidden" />
            </div>
            <div className="pb-1">
              <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{profile.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-full bg-maroon-50 px-3 py-0.5 font-medium text-maroon-800">
                  {roleNames[profile.role] || profile.role}
                </span>
                {branches.length > 0 && (
                  <span className="flex items-center gap-1 text-slate-600">
                    <Building2 className="size-4" /> {branches.join(", ")}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {profile.photoUrl && (
              <Button variant="outline" onClick={removePhoto} disabled={photoBusy} className="cursor-pointer">
                <Trash2 className="size-4" /> Remove photo
              </Button>
            )}
            {!editing && (
              <Button onClick={startEdit} className="cursor-pointer">
                <Pencil className="size-4" /> Edit profile
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* personal details */}
      <Section
        title="Personal details"
        subtitle={editing ? "Change what you need, then press Save." : undefined}
        action={
          editing && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(false)} disabled={saving} className="cursor-pointer">
                Cancel
              </Button>
              <Button onClick={save} disabled={saving} className="cursor-pointer">
                {saving ? "Saving..." : "Save"}
              </Button>
            </div>
          )
        }
      >
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
          <Row label="Full name">
            {editing ? <input className={inputCls} value={form.name} onChange={set("name")} /> : <Value>{profile.name}</Value>}
          </Row>
          <Row label="Mobile number (your login)">
            {editing ? (
              <input className={inputCls} value={form.phoneNumber} onChange={set("phoneNumber")} inputMode="numeric" maxLength={10} />
            ) : (
              <Value>{profile.phoneNumber}</Value>
            )}
          </Row>
          <Row label="Email">
            {editing ? <input type="email" className={inputCls} value={form.email} onChange={set("email")} /> : <Value>{profile.email}</Value>}
          </Row>
          <Row label="Date of birth">
            {editing ? (
              <input type="date" className={inputCls} value={form.dateOfBirth} onChange={set("dateOfBirth")} max={new Date().toISOString().slice(0, 10)} />
            ) : (
              <Value>{profile.dateOfBirth ? showDate(profile.dateOfBirth) : ""}</Value>
            )}
          </Row>
          <Row label="Address" wide>
            {editing ? <input className={inputCls} value={form.address} onChange={set("address")} /> : <Value>{profile.address}</Value>}
          </Row>
        </div>
        {editing && (
          <p className="mt-4 text-xs text-slate-500">Your mobile number is also your login, so use the new number next time you log in.</p>
        )}
      </Section>

      {/* work details */}
      <Section title="Work details" subtitle="Role, branch and subjects are set by your administrator.">
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
          <Row label="Role">
            <Value>{roleNames[profile.role] || profile.role}</Value>
          </Row>
          <Row label={branches.length > 1 ? "Branches" : "Branch"}>
            <Value>{branches.join(", ")}</Value>
          </Row>
          <Row label="Date of joining">
            {editing ? (
              <input type="date" className={inputCls} value={form.joiningDate} onChange={set("joiningDate")} max={new Date().toISOString().slice(0, 10)} />
            ) : (
              <Value>{profile.joiningDate ? showDate(profile.joiningDate) : ""}</Value>
            )}
          </Row>
          <Row label="Account status">
            <Value>{profile.isActive ? "Active" : "Inactive"}</Value>
          </Row>
          {profile.role === "STAFF" && profile.shiftStartTime && (
            <Row label="Shift timing">
              <Value>
                {timeOf(profile.shiftStartTime)} - {timeOf(profile.shiftEndTime)}
              </Value>
            </Row>
          )}
          {profile.role === "FACULTY" && (
            <Row label="Subjects" wide>
              {subjects.length ? (
                <div className="flex flex-wrap gap-2">
                  {subjects.map((s) => (
                    <span key={s} className="rounded-full bg-stone-100 px-3 py-1 text-sm text-slate-700">
                      {s}
                    </span>
                  ))}
                </div>
              ) : (
                <Value />
              )}
            </Row>
          )}
        </div>
      </Section>

      {/* security */}
      <Section title="Security" subtitle="Choose a password that is at least 6 characters long.">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Row label="Old password">
            <input type={showPass ? "text" : "password"} className={inputCls} value={oldPass} onChange={(e) => setOldPass(e.target.value)} autoComplete="current-password" />
          </Row>
          <Row label="New password">
            <input type={showPass ? "text" : "password"} className={inputCls} value={newPass} onChange={(e) => setNewPass(e.target.value)} autoComplete="new-password" />
          </Row>
          <Row label="Confirm new password">
            <input type={showPass ? "text" : "password"} className={inputCls} value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} autoComplete="new-password" />
          </Row>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={changePassword} disabled={passBusy} className="cursor-pointer">
            <KeyRound className="size-4" /> {passBusy ? "Changing..." : "Change password"}
          </Button>
          <button
            onClick={() => setShowPass((v) => !v)}
            className="flex cursor-pointer items-center gap-1 text-sm text-slate-600 hover:text-slate-900"
          >
            {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {showPass ? "Hide" : "Show"} passwords
          </button>
        </div>
      </Section>

      <PasskeyCard />
    </div>
  );
};

export default MyProfile;
