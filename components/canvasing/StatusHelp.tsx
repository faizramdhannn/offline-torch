"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { Modal } from "@/components/shared/Modal";
import { RESULT_STATUS_OPTIONS, STATUS_INFO, StatusBadge } from "./DomainBadges";
import { LOST_STATUSES, PIPELINE_STATUSES } from "@/lib/canvasingReport";

// Kelompok sama dengan tab Report: Deal / masih berjalan / gugur.
const GROUPS = [
  { title: "Masih berjalan", match: (s: string) => PIPELINE_STATUSES.includes(s) },
  { title: "Berhasil", match: (s: string) => s === "Deal" },
  { title: "Gugur", match: (s: string) => LOST_STATUSES.includes(s) },
];

/** Tombol "i" + jendela pengertian tiap status canvasing. */
export function StatusHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Pengertian status"
        aria-label="Pengertian status"
        className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-500 transition-colors hover:border-primary/40 hover:text-primary"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Pengertian Status" description="Kapan tiap status canvasing dipakai">
        <div className="space-y-4">
          {GROUPS.map((g) => (
            <section key={g.title}>
              <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-400">{g.title}</h3>
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                {RESULT_STATUS_OPTIONS.filter(g.match).map((s) => (
                  <li key={s} className="px-3 py-2.5">
                    <StatusBadge status={s} />
                    <p className="mt-1 text-xs font-medium text-gray-800">{STATUS_INFO[s].meaning}</p>
                    <p className="mt-0.5 text-[11px] text-gray-500">{STATUS_INFO[s].when}</p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Modal>
    </>
  );
}
