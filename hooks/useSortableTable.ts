"use client";

import { useMemo, useState } from "react";

export type SortDirection = "asc" | "desc";

// Tanggal → waktu (ms); NaN bila bukan tanggal. Mengerti "yyyy-mm-dd[ T]hh:mm", ISO penuh, dan "dd/mm/yyyy[ hh:mm:ss]".
// Tanpa ini angka pertama saja yang terbaca (tahun/hari), sehingga urutan tanggal salah.
export function dateTime(v: unknown): number {
  const s = String(v ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (m) return Date.UTC(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  return NaN;
}

export function compareValues(a: unknown, b: unknown): number {
  const ta = dateTime(a), tb = dateTime(b);
  if (!isNaN(ta) || !isNaN(tb)) return isNaN(ta) ? -1 : isNaN(tb) ? 1 : ta - tb; // bukan tanggal/kosong dianggap paling lama
  const an = typeof a === "number" ? a : parseFloat(String(a ?? "").replace(/[^0-9.-]/g, ""));
  const bn = typeof b === "number" ? b : parseFloat(String(b ?? "").replace(/[^0-9.-]/g, ""));
  const looksNumeric = (v: unknown) => typeof v === "number" || (v !== null && v !== undefined && v !== "" && !isNaN(parseFloat(String(v).replace(/[^0-9.-]/g, ""))) && /[0-9]/.test(String(v)));
  if (looksNumeric(a) && looksNumeric(b) && !isNaN(an) && !isNaN(bn)) {
    return an - bn;
  }
  return String(a ?? "").localeCompare(String(b ?? ""), "id");
}

// Sort helper dipakai bareng SortableTh — klik header tabel untuk toggle
// asc/desc, dipakai konsisten di semua halaman list yang punya tabel.
export function useSortableTable<T extends Record<string, any>>(
  data: T[],
  defaultKey?: keyof T,
  defaultDir: SortDirection = "asc",
) {
  const [sortKey, setSortKey] = useState<keyof T | null>(defaultKey ?? null);
  const [sortDir, setSortDir] = useState<SortDirection>(defaultDir);

  const sorted = useMemo(() => {
    if (!sortKey) return data;
    const copy = [...data];
    copy.sort((a, b) => {
      const cmp = compareValues(a[sortKey], b[sortKey]);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [data, sortKey, sortDir]);

  const toggleSort = (key: keyof T) => {
    setSortKey((prevKey) => {
      if (prevKey === key) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        return prevKey;
      }
      setSortDir("asc");
      return key;
    });
  };

  return { sorted, sortKey, sortDir, toggleSort };
}
