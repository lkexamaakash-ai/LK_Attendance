"use client";
import { Button } from "@/components/ui/button";
import { startRegistration, browserSupportsWebAuthn } from "@simplewebauthn/browser";
import { Fingerprint, Smartphone, Trash2 } from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errorText } from "../students/shared";

const guessDevice = () => {
  const ua = navigator.userAgent || "";
  const where = /iPhone|iPad/.test(ua) ? "iPhone" : /Android/.test(ua) ? "Android phone" : /Windows/.test(ua) ? "Windows computer" : /Mac/.test(ua) ? "Mac" : "This device";
  const browser = /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Edg\//.test(ua) ? "Edge" : /Firefox/.test(ua) ? "Firefox" : /Chrome/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
  return browser ? `${where} (${browser})` : where;
};

const showDate = (v) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "Never";

// Add or remove the fingerprint / face / screen-lock login of this phone.
const PasskeyCard = () => {
  const [supported, setSupported] = useState(null);
  const [list, setList] = useState([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(null); // id waiting for "yes, remove"

  const load = useCallback(async () => {
    try {
      const { data } = await api("get", "auth/passkeys");
      setList(data.data || []);
    } catch {
      /* the card still works for adding */
    }
  }, []);

  useEffect(() => {
    setSupported(browserSupportsWebAuthn());
    setName(guessDevice());
    load();
  }, [load]);

  const add = async () => {
    try {
      setBusy(true);
      const { data } = await api("post", "auth/passkey/register/options");
      const response = await startRegistration(data.data.options);
      await api("post", "auth/passkey/register/verify", {
        response,
        challengeToken: data.data.challengeToken,
        deviceName: name,
      });
      toast.success("Fingerprint login is on for this phone");
      load();
    } catch (err) {
      if (err?.name === "NotAllowedError") toast.error("Cancelled. Nothing was added.");
      else if (err?.name === "InvalidStateError") toast.error("This phone is already added.");
      else toast.error(errorText(err, "Could not turn on fingerprint login on this phone"));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id) => {
    try {
      await api("delete", `auth/passkeys/${id}`);
      toast.success("Removed");
      setSure(null);
      load();
    } catch (err) {
      toast.error(errorText(err, "Could not remove it"));
    }
  };

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-maroon-50 text-maroon-700">
          <Fingerprint className="size-5" />
        </span>
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Fingerprint login</h2>
          <p className="text-sm text-slate-500">
            Log in with your phone&apos;s fingerprint, face or screen lock instead of typing your phone number and password.
          </p>
        </div>
      </div>

      {supported === false ? (
        <p className="rounded-lg bg-stone-50 p-3 text-sm text-slate-600">
          This browser cannot do fingerprint login. Open the app in Chrome or Safari on your phone.
        </p>
      ) : (
        <>
          {list.length > 0 && (
            <ul className="mb-4 divide-y divide-stone-100 rounded-lg border border-stone-200">
              {list.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="flex items-center gap-3">
                    <Smartphone className="size-5 text-slate-400" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">{p.deviceName || "Phone"}</p>
                      <p className="text-xs text-slate-500">
                        Added {showDate(p.createdAt)} · Last used {showDate(p.lastUsedAt)}
                      </p>
                    </div>
                  </div>
                  {sure === p.id ? (
                    <div className="flex items-center gap-2 text-sm">
                      <span className="text-slate-600">Remove?</span>
                      <button onClick={() => remove(p.id)} className="cursor-pointer font-medium text-red-600 hover:underline">
                        Yes
                      </button>
                      <button onClick={() => setSure(null)} className="cursor-pointer text-slate-600 hover:underline">
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setSure(p.id)}
                      className="flex cursor-pointer items-center gap-1 text-sm text-slate-500 hover:text-red-600"
                    >
                      <Trash2 className="size-4" /> Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-[200px] flex-1 text-sm text-slate-600">
              Name of this phone
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                className="mt-1 h-11 w-full rounded-lg border border-stone-300 px-3 text-sm outline-none focus:border-maroon-400"
              />
            </label>
            <Button onClick={add} disabled={busy || supported === null} className="cursor-pointer">
              <Fingerprint className="size-4" /> {busy ? "Waiting for fingerprint..." : list.length ? "Add this phone" : "Turn on for this phone"}
            </Button>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Your fingerprint stays on your phone. Do not turn this on for a phone that other people also use. Your password
            keeps working.
          </p>
        </>
      )}
    </section>
  );
};

export default PasskeyCard;
