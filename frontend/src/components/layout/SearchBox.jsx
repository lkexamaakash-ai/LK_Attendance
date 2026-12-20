"use client";
import { Search } from "lucide-react";
import React from "react";

// A search box for lists. Used with matchesSearch() below to filter by name or phone number.
const SearchBox = ({ value, onChange, placeholder = "Search by name or phone number", className = "" }) => (
  <div className={`relative w-full max-w-sm ${className}`}>
    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="h-10 w-full rounded-md border border-stone-300 bg-white pl-9 pr-3 text-sm outline-none focus:border-gold-500"
    />
  </div>
);

export const matchesSearch = (person, query) => {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  const digits = q.replace(/\D/g, "");
  return (
    String(person.name || "").toLowerCase().includes(q) ||
    (digits.length > 0 && String(person.phoneNumber || "").includes(digits))
  );
};

export default SearchBox;
