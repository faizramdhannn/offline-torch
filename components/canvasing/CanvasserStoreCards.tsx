"use client";

import type { StoreCanvassers } from "@/lib/canvassers";

const PARTS = [["deal", "Deal", "#10B981"], ["pipeline", "Masih berjalan", "#3B82F6"], ["lost", "Gugur", "#F87171"]] as const;

function Bar({ value, max }: { value: { deal: number; pipeline: number; lost: number }; max: number }) {
  return (
    <div className="flex h-2 overflow-hidden rounded bg-gray-100">
      {PARTS.map(([key, , color]) => <div key={key} style={{ width: `${(value[key] / max) * 100}%`, background: color }} />)}
    </div>
  );
}

function Counts({ value }: { value: { deal: number; pipeline: number; lost: number } }) {
  return (
    <p className="flex flex-wrap gap-x-3 text-[11px] tabular-nums text-gray-600">
      {PARTS.map(([key, label, color]) => (
        <span key={key} className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm" style={{ background: color }} />{label} <b>{value[key]}</b></span>
      ))}
    </p>
  );
}

/** Satu kartu per toko: total kunjungan toko, lalu jumlah per Taft (semua angka tertulis). */
export function CanvasserStoreCards({ stores, toTitleCase }: { stores: StoreCanvassers[]; toTitleCase: (s: string) => string }) {
  if (!stores.length) return <p className="rounded-2xl border border-gray-200 bg-white py-10 text-center text-sm text-gray-400">Tidak ada data</p>;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {stores.map((s) => {
        const max = Math.max(1, ...s.people.map((p) => p.total));
        return (
          <div key={s.store} className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm font-bold text-gray-900">{toTitleCase(s.store)}</p>
              <p className="text-right leading-none">
                <span className="text-2xl font-semibold tabular-nums text-gray-900">{s.total}</span>
                <span className="block text-[10px] text-gray-400">kunjungan</span>
              </p>
            </div>
            <div className="mt-2 space-y-1.5"><Bar value={s} max={s.total || 1} /><Counts value={s} /></div>
            <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-100">
              {s.people.map((p) => (
                <li key={p.name} className="space-y-1 py-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="min-w-0 break-words text-xs font-semibold text-gray-800">
                      {p.name}
                      {!p.known && <span className="ml-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">belum cocok</span>}
                    </p>
                    <p className={`shrink-0 text-sm font-bold tabular-nums ${p.total ? "text-gray-900" : "text-gray-300"}`}>{p.total}</p>
                  </div>
                  {p.total > 0 && (
                    <>
                      <Bar value={p} max={max} />
                      <p className="text-[11px] text-gray-500">{p.days} hari aktif · sendiri {p.solo}, tim {p.team}</p>
                      <Counts value={p} />
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
