"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { Modal } from "@/components/shared/Modal";
import { CODE_COLORS, RECAP_KEYS, WORK_HOURS, OVERTIME_HOURS, FULL_OVERTIME_SPECIAL } from "./constants";
import { loadTimeSchedule } from "./timeSchedule";
import type { TimeCode } from "./types";

// Arti singkat bila sheet time_schedule belum punya keterangan untuk kode tersebut.
const FALLBACK: Record<string, string> = Object.fromEntries(RECAP_KEYS.map((r) => [r.key, r.label.replace(/\s*\(.*\)$/, "")]));

/**
 * Tombol "i" + jendela keterangan kode jadwal (P, S, F, MF, O, C, +, I, A, M):
 * arti & jam masuk–pulang (dari sheet time_schedule: definition_code, time_start, time_end),
 * plus jam kerja & lembur terjadwal yang dipakai hitungan. Daftar diambil sekali saat dibuka pertama kali.
 */
export function CodeInfo() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<TimeCode[] | null>(null);
  const [failed, setFailed] = useState(false);

  const show = () => {
    setOpen(true);
    if (rows || failed) return;
    loadTimeSchedule()
      .then((list: TimeCode[]) => {
        const seen = new Set<string>();
        setRows(list.filter((t) => {
          const c = String(t.code_time || "").trim();
          if (!c || seen.has(c)) return false;
          seen.add(c);
          return true;
        }));
      })
      .catch(() => { setFailed(true); setRows([]); });
  };

  // Jam kerja: utamakan kolom work_hours di sheet; cadangan aturan bawaan.
  const hours = (c: string, sheet?: string) => {
    const n = parseFloat(String(sheet ?? "").replace(",", "."));
    const v = isNaN(n) ? (c === "F" ? WORK_HOURS.F : WORK_HOURS[c]) : n;
    return v ? `${v} jam` : "—";
  };
  // Lembur: utamakan kolom `overtime` di sheet time_schedule; bila kosong pakai aturan bawaan di kode.
  const overtime = (c: string, sheet?: string) => {
    const n = parseFloat(String(sheet ?? "").replace(",", "."));
    const v = isNaN(n) ? OVERTIME_HOURS[c] : n;
    if (!v) return "—";
    return c === "F" ? `${v} jam (${FULL_OVERTIME_SPECIAL} jam di Karawang, Purwokerto, Jogja)` : `${v} jam`;
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        title="Keterangan kode jadwal"
        aria-label="Keterangan kode jadwal"
        className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 shadow-sm transition-colors hover:border-primary/40 hover:text-primary"
      >
        <Info className="h-4 w-4" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Keterangan Kode Jadwal" description="Arti tiap kode di jadwal, jam, dan hitungan jam kerja" maxWidth="max-w-2xl">
        <div className="overflow-x-auto" data-stack="off">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-gray-200 text-left text-[11px] text-gray-500">
                <th className="px-2 py-1.5 font-semibold">Kode</th>
                <th className="px-2 py-1.5 font-semibold">Arti</th>
                <th className="px-2 py-1.5 font-semibold">Jam masuk – pulang</th>
                <th className="px-2 py-1.5 font-semibold">Jam kerja</th>
                <th className="px-2 py-1.5 font-semibold">Lembur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(rows === null ? [] : rows.length ? rows.map((t) => ({
                code: String(t.code_time).trim(),
                text: String(t.definition_code || "").trim(),
                ot: t.overtime,
                wh: t.work_hours,
                time: t.time_start && t.time_end ? `${String(t.time_start).trim()} – ${String(t.time_end).trim()}` : "",
              })) : Object.keys(CODE_COLORS).map((c) => ({ code: c, text: FALLBACK[c] || "", time: "", ot: undefined, wh: undefined }))).map(({ code, text, time, ot, wh }) => (
                <tr key={code}>
                  <td className="px-2 py-1.5"><span className={`inline-block min-w-[28px] rounded px-1.5 py-0.5 text-center text-[11px] font-bold ${CODE_COLORS[code] || "bg-gray-100 text-gray-700"}`}>{code}</span></td>
                  <td className="px-2 py-1.5 text-gray-800">{text || "—"}</td>
                  <td className="px-2 py-1.5 whitespace-nowrap text-gray-800">{time || "—"}</td>
                  <td className="px-2 py-1.5 text-gray-600">{hours(code, wh)}</td>
                  <td className="px-2 py-1.5 text-gray-600">{overtime(code, ot)}</td>
                </tr>
              ))}
              {rows === null && <tr><td colSpan={5} className="px-2 py-3 text-gray-400">Memuat…</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[11px] text-gray-500">
          {failed ? "Keterangan dari sheet gagal dimuat; yang tampil hanya arti dasar. " : ""}
          Arti dan jam masuk–pulang diambil dari sheet <b>time_schedule</b>. Total jam di tabel jadwal = jam kerja + lembur; di Karawang, Purwokerto, dan Jogja kode F ditambah 1 jam.
        </p>
      </Modal>
    </>
  );
}
