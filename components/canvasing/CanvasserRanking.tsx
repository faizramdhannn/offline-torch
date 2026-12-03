"use client";

import { useState } from "react";
import type { PersonStat } from "@/lib/canvassers";

const PARTS = [["deal", "Deal", "#10B981"], ["pipeline", "Masih berjalan", "#3B82F6"], ["lost", "Gugur", "#F87171"]] as const;

/** Peringkat canvasser per orang, semua angka tertulis (tanpa perlu hover). */
export function CanvasserRanking({ people, toTitleCase }: { people: PersonStat[]; toTitleCase: (s: string) => string }) {
  const [all, setAll] = useState(false);
  const max = people[0]?.total || 1;
  if (!people.length) return <p className="py-10 text-center text-sm text-gray-400">Tidak ada data</p>;
  return (
    <div>
      <ol className="divide-y divide-gray-100">
        {(all ? people : people.slice(0, 10)).map((p, i) => (
          <li key={p.name} className="flex gap-3 py-3">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${i < 3 ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600"}`}>{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="min-w-0 break-words text-sm font-semibold text-gray-900">
                  {p.name}
                  {!p.known && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">belum cocok dengan master Taft</span>}
                </p>
                <p className="shrink-0 text-sm font-bold tabular-nums text-gray-900">{p.total} <span className="text-[11px] font-normal text-gray-400">kunjungan</span></p>
              </div>
              <p className="text-[11px] text-gray-500">
                {p.stores.map(toTitleCase).join(", ")} · {p.days} hari aktif · {(p.total / (p.days || 1)).toFixed(1).replace(".", ",")} per hari · sendiri {p.solo}, tim {p.team}
              </p>
              <div className="mt-1.5 flex h-2.5 overflow-hidden rounded bg-gray-100">
                {PARTS.map(([key, , color]) => <div key={key} style={{ width: `${(p[key] / max) * 100}%`, background: color }} />)}
              </div>
              <p className="mt-1 flex flex-wrap gap-x-3 text-[11px] tabular-nums text-gray-600">
                {PARTS.map(([key, label, color]) => (
                  <span key={key} className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: color }} />{label} <b>{p[key]}</b></span>
                ))}
              </p>
            </div>
          </li>
        ))}
      </ol>
      {people.length > 10 && (
        <button type="button" onClick={() => setAll(!all)} className="min-h-9 text-xs font-medium text-gray-500 underline">
          {all ? "Ringkas" : `Lihat semua (${people.length})`}
        </button>
      )}
    </div>
  );
}
