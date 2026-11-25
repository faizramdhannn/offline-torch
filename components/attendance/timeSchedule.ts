"use client";

import { useEffect, useState } from "react";
import { setSheetSchedule } from "./utils";
import type { TimeCode } from "./types";

// Sheet time_schedule dibaca sekali per muat halaman (cache server 5 menit) dan dipakai bersama:
// hitungan lembur di tabel (lewat setSheetSchedule) dan tombol "i" (CodeInfo).
let loading: Promise<TimeCode[]> | null = null;

export function loadTimeSchedule(): Promise<TimeCode[]> {
  if (!loading) {
    loading = fetch("/api/attendance/meta?type=time_schedule")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((rows) => {
        const list: TimeCode[] = Array.isArray(rows) ? rows : [];
        setSheetSchedule(list);
        return list;
      })
      .catch((e) => { loading = null; throw e; }); // gagal → boleh dicoba lagi; hitungan memakai aturan bawaan
  }
  return loading;
}

/** Panggil di halaman Attendance: memuat jadwal dari sheet lalu me-render ulang agar hitungan memakai nilai sheet. */
export function useTimeSchedule(): TimeCode[] | null {
  const [rows, setRows] = useState<TimeCode[] | null>(null);
  useEffect(() => {
    let live = true;
    loadTimeSchedule().then((r) => live && setRows(r)).catch(() => live && setRows([]));
    return () => { live = false; };
  }, []);
  return rows;
}
