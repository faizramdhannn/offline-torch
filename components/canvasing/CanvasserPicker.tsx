"use client";

import { useEffect, useState } from "react";
import { joinNames, MAX_CANVASSERS, resolveCanvassers, taftStore, type Taft } from "@/lib/canvassers";

export type TaftOption = Taft;

const title = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

/** Pilih jumlah orang (1–4), lalu Taft untuk tiap orang. Nilai disimpan sebagai "Nama A & Nama B". */
export function CanvasserPicker({ value, store, tafts, onChange }: { value: string; store: string; tafts: TaftOption[]; onChange: (v: string) => void }) {
  const [slots, setSlots] = useState<string[] | null>(null);

  // Isian awal (edit data lama): nama yang dikenali langsung terpilih, yang tidak dikenali harus dipilih ulang.
  useEffect(() => {
    if (slots || !tafts.length) return;
    const initial = resolveCanvassers(value, store, tafts).slice(0, MAX_CANVASSERS).map((p) => (p.known ? p.name : ""));
    setSlots(initial.length ? initial : [""]);
    if (initial.length && initial.every(Boolean)) onChange(joinNames(initial));
  }, [slots, tafts, value, store, onChange]);

  if (!slots) return <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-400">Memuat daftar Taft...</p>;

  const own = tafts.filter((t) => t.store === taftStore(store));
  // Akun yang bukan toko (admin) memilih dari semua toko.
  const groups = [...new Set((own.length ? own : tafts).map((t) => t.store))];
  const options = own.length ? own : tafts;

  const update = (next: string[]) => {
    setSlots(next);
    onChange(joinNames(next.filter(Boolean)));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {Array.from({ length: MAX_CANVASSERS }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" onClick={() => update(Array.from({ length: n }, (_, i) => slots[i] ?? ""))}
            className={`min-h-9 min-w-[64px] rounded-lg border px-3 text-xs font-medium ${slots.length === n ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 text-gray-600 hover:border-gray-400"}`}>
            {n} orang
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {slots.map((name, i) => (
          <select key={i} required value={name} aria-label={`Canvasser ${i + 1}`}
            onChange={(e) => update(slots.map((s, j) => (j === i ? e.target.value : s)))}
            className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-800 outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10">
            <option value="">Pilih Taft {slots.length > 1 ? i + 1 : ""}</option>
            {name && !options.some((t) => t.name === name) && <option value={name}>{name}</option>}
            {groups.map((g) => (
              <optgroup key={g} label={`Torch ${title(g)}`}>
                {options.filter((t) => t.store === g && (t.name === name || !slots.includes(t.name))).map((t) => (
                  <option key={t.name} value={t.name}>{t.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        ))}
      </div>
    </div>
  );
}
